#!/usr/bin/env python3
"""
Black-box acceptance & regression verification suite for INHS SSLG StudentSphere.

Verifies all Acceptance Criteria from ORIGINAL_REQUEST.md and SPEC.md §6:
  1. `npm run lint` and `npm run build` pass with zero errors and zero chunk/asset warnings.
  2. `vercel.json` exists and routes non-asset SPA paths to `/index.html` while returning
     HTTP 404 for missing `/assets/...` requests.
  3. Across viewports 1440x900, 1366x768, 1280x720, 1024x768, and 390x844 in both light
     and dark modes:
       - Zero console errors, zero uncaught page errors, zero 4xx/5xx same-origin failures.
       - Every rendered <img> (Welcome modal dual logos, hero slides, president, projects,
         campus, officers) has `complete === true && naturalWidth > 0`.
       - Zero horizontal overflow (`scrollWidth <= clientWidth`).
       - Desktop `.brand-text` stays single-line and header/nav/actions have zero overlap;
         mobile drawer toggles cleanly (`fa-bars`/`fa-xmark`, `aria-expanded`, Escape/close)
         with readable contrast in both light and dark modes.
       - Hero `.hero-dots` bounding box top is >= 12px below `.hero-subtitle` bottom and
         `#typing-text` bottom, and `.hero-content` is not clipped.
       - Interactive flows (Welcome modal role options, login/register view switching,
         `inert` on dismissed gate, hero carousel prev/next/dots, theme toggles on public
         and `/admin/login`, route navigation, unauthenticated dashboard redirects).
       - CSS scoping on `/resolutions` and `/announcements`, instant `.stat-card` theme
         transition, and WCAG contrast checks in dark mode.

Usage:
  python tests/verify_site.py [--skip-build] [--verbose] [--output-json PATH] [--screenshots-dir PATH]
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import mimetypes
import os
import re
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT_DIR / "dist"
PUBLIC_DIR = ROOT_DIR / "public"
VERCEL_JSON = ROOT_DIR / "vercel.json"

VIEWPORTS = [
    (1440, 900),
    (1366, 768),
    (1280, 720),
    (1024, 768),
    (390, 844),
]

PUBLIC_ROUTES = [
    "/",
    "/officers",
    "/announcements",
    "/resolutions",
    "/feedback",
    "/admin/login",
]

EXPECTED_ASSETS = [
    "/assets/logos/inhs-logo.png",
    "/assets/logos/sslg-logo.png",
    "/assets/images/hero/hero-1.jpg",
    "/assets/images/hero/hero-2.jpg",
    "/assets/images/hero/hero-3.jpg",
    "/assets/images/officers/president.png",
    "/assets/images/officers/vp.jpg",
    "/assets/images/officers/secretary.jpg",
    "/assets/images/projects/project-1.jpg",
    "/assets/images/projects/project-2.jpg",
    "/assets/images/projects/project-3.png",
    "/assets/images/campus/inhs-campus.jpg",
]

CHROME_CANDIDATES = [
    os.environ.get("PW_EXECUTABLE", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


@dataclass
class CheckSuite:
    passed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)

    def ok(self, name: str, info: str = "") -> None:
        msg = f"{name}" + (f" ({info})" if info else "")
        self.passed.append(msg)

    def fail(self, name: str, reason: str) -> None:
        self.failed.append(f"{name}: {reason}")

    def warn(self, name: str, reason: str) -> None:
        self.warnings.append(f"{name}: {reason}")

    def check(self, cond: bool, name: str, reason: str, info: str = "") -> bool:
        if cond:
            self.ok(name, info)
            return True
        self.fail(name, reason)
        return False


def find_browser_executable() -> str:
    for path in CHROME_CANDIDATES:
        if path and Path(path).is_file():
            return path
    raise FileNotFoundError(
        "No Chromium/Chrome/Edge executable found. Set PW_EXECUTABLE to a browser binary."
    )


def run_cmd(cmd: list[str], cwd: Path) -> tuple[int, str, str]:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=(os.name == "nt"),
    )
    return proc.returncode, proc.stdout, proc.stderr


class VercelSpaHandler(http.server.SimpleHTTPRequestHandler):
    """Serves `dist/` using `vercel.json` SPA rewrite semantics:
    - Existing static files under `dist/` are served directly.
    - Missing `/assets/...` requests return HTTP 404 (never `index.html`).
    - All other non-asset routes rewrite to `/index.html` with HTTP 200.
    """

    def __init__(self, *args: Any, directory: str, **kwargs: Any) -> None:
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return  # Keep test output clean

    def do_GET(self) -> None:  # noqa: N802
        req_path = self.path.split("?", 1)[0].split("#", 1)[0]
        rel = req_path.lstrip("/")
        target = (Path(self.directory) / rel).resolve()
        root_resolved = Path(self.directory).resolve()

        # Prevent path traversal
        if root_resolved not in target.parents and target != root_resolved:
            self.send_error(403, "Forbidden")
            return

        if target.is_file():
            super().do_GET()
            return

        if req_path.startswith("/assets/"):
            self.send_error(404, f"Asset not found: {req_path}")
            return

        # SPA fallback to index.html
        index_file = root_resolved / "index.html"
        if not index_file.is_file():
            self.send_error(500, "dist/index.html missing")
            return
        data = index_file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_spa_server(dist_dir: Path) -> tuple[ReusableTCPServer, int]:
    handler = functools.partial(VercelSpaHandler, directory=str(dist_dir))
    server = ReusableTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def http_get(url: str) -> tuple[int, str, bytes]:
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.headers.get("Content-Type", ""), err.read()


def check_build_and_static(suite: CheckSuite, skip_build: bool) -> None:
    if not skip_build:
        code, out, err = run_cmd(["npm", "run", "lint"], ROOT_DIR)
        combined = f"{out}\n{err}".strip()
        suite.check(code == 0, "npm run lint", f"exit={code}\n{combined}")

        code, out, err = run_cmd(["npm", "run", "build"], ROOT_DIR)
        combined = f"{out}\n{err}".strip()
        suite.check(code == 0, "npm run build", f"exit={code}\n{combined}")
        has_chunk_warn = bool(
            re.search(r"chunks are larger than 500 kB", combined, re.IGNORECASE)
        )
        has_depr_warn = bool(
            re.search(r"deprecated|manualChunks is deprecated", combined, re.IGNORECASE)
        )
        has_missing_asset_warn = bool(
            re.search(r"didn't resolve at build time|unresolved", combined, re.IGNORECASE)
        )
        suite.check(
            not has_chunk_warn,
            "build chunk-size warnings",
            f"Build emitted >500kB chunk warning:\n{combined}",
        )
        suite.check(
            not has_depr_warn,
            "build deprecation warnings",
            f"Build emitted deprecation warning:\n{combined}",
        )
        suite.check(
            not has_missing_asset_warn,
            "build missing-asset warnings",
            f"Build emitted unresolved asset warning:\n{combined}",
        )

    suite.check(DIST_DIR.is_dir() and (DIST_DIR / "index.html").is_file(), "dist/index.html exists", "Run `npm run build` first")

    if suite.check(VERCEL_JSON.is_file(), "vercel.json exists", "Missing vercel.json at project root"):
        try:
            vdata = json.loads(VERCEL_JSON.read_text(encoding="utf-8"))
            rewrites = vdata.get("rewrites", [])
            has_spa_rule = any(
                isinstance(r, dict)
                and r.get("destination") == "/index.html"
                and "assets" in str(r.get("source", ""))
                for r in rewrites
            )
            suite.check(
                has_spa_rule,
                "vercel.json non-asset SPA rewrite",
                f"Expected /((?!assets/).*) -> /index.html rewrite, got: {rewrites}",
            )
        except Exception as exc:
            suite.fail("vercel.json valid JSON", str(exc))

    # Asset presence and optimization sanity
    for asset_path in EXPECTED_ASSETS:
        full = PUBLIC_DIR / asset_path.lstrip("/")
        suite.check(full.is_file(), f"public asset exists {asset_path}", f"Missing {full}")

    # Static CSS scoping: navbar.css, responsive.css, dark.css must not use bare `header` / `nav` selectors
    bare_selector_re = re.compile(r"(?:^|[\s>+~])(header|nav)(?![#.\w-])", re.IGNORECASE)
    for rel_css in ("src/styles/navbar.css", "src/styles/responsive.css", "src/styles/dark.css"):
        css_path = ROOT_DIR / rel_css
        if suite.check(css_path.is_file(), f"CSS file exists {rel_css}", f"Missing {css_path}"):
            raw_css = css_path.read_text(encoding="utf-8")
            stripped = re.sub(r"/\*.*?\*/", "", raw_css, flags=re.DOTALL)
            leaks: list[str] = []
            for block in stripped.split("{")[:-1]:
                sel_part = block.rsplit("}", 1)[-1].rsplit(";", 1)[-1].strip()
                if not sel_part or sel_part.startswith("@"):
                    continue
                for sel in sel_part.split(","):
                    s = sel.strip()
                    if s and bare_selector_re.search(s):
                        leaks.append(s)
            suite.check(
                not leaks,
                f"CSS scoping no bare header/nav selectors in {rel_css}",
                f"Bare header/nav selectors found: {leaks}",
            )

    hero3 = PUBLIC_DIR / "assets/images/hero/hero-3.jpg"
    if hero3.is_file():
        size = hero3.stat().st_size
        suite.check(
            size <= 1_048_576,
            "hero-3.jpg optimized (<1MB)",
            f"hero-3.jpg is {size:,} bytes (still oversized)",
            f"{size // 1024} KB",
        )

    sslg_logo = PUBLIC_DIR / "assets/logos/sslg-logo.png"
    if sslg_logo.is_file():
        size = sslg_logo.stat().st_size
        suite.check(
            size <= 160_000,
            "sslg-logo.png optimized (<=160KB)",
            f"sslg-logo.png is {size:,} bytes (metadata/compression not optimized)",
            f"{size // 1024} KB",
        )


def check_http_spa_and_assets(suite: CheckSuite, base_url: str) -> None:
    for route in PUBLIC_ROUTES + ["/student-dashboard", "/admin/dashboard", "/admin"]:
        status, ctype, body = http_get(f"{base_url}{route}")
        text = body.decode("utf-8", errors="replace")
        suite.check(
            status == 200 and 'id="root"' in text and "text/html" in ctype,
            f"HTTP SPA fallback {route}",
            f"status={status}, content-type={ctype}",
        )

    for missing in ["/assets/nonexistent-check.png", "/assets/images/missing-file.jpg"]:
        status, _, _ = http_get(f"{base_url}{missing}")
        suite.check(
            status == 404,
            f"HTTP missing asset returns 404 ({missing})",
            f"Expected 404, got {status}",
        )

    for asset_path in EXPECTED_ASSETS:
        status, ctype, body = http_get(f"{base_url}{asset_path}")
        expected_mime, _ = mimetypes.guess_type(asset_path)
        suite.check(
            status == 200 and len(body) > 0 and (ctype.startswith("image/") or (expected_mime and expected_mime in ctype)),
            f"HTTP asset {asset_path}",
            f"status={status}, content-type={ctype}, bytes={len(body)}",
        )


# JS snippet injected on browser pages to measure contrast, image status, overlaps, etc.
JS_HELPERS = r"""
window.__sslgAudit = {
  parseColor(str) {
    if (!str) return null;
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4]),
    };
  },
  blend(fg, bg) {
    const a = fg.a;
    return {
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a)),
      a: 1,
    };
  },
  effectiveBg(el) {
    const chain = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = this.parseColor(getComputedStyle(cur).backgroundColor);
      if (bg && bg.a > 0) chain.push(bg);
      cur = cur.parentElement;
    }
    let base = document.body.classList.contains('dark')
      ? { r: 17, g: 24, b: 39, a: 1 }
      : { r: 255, g: 255, b: 255, a: 1 };
    for (let i = chain.length - 1; i >= 0; i--) {
      base = this.blend(chain[i], base);
    }
    return base;
  },
  luminance(c) {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  },
  contrast(fg, bg) {
    const l1 = this.luminance(fg);
    const l2 = this.luminance(bg);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  },
  measureElementContrast(selector) {
    const els = Array.from(document.querySelectorAll(selector));
    return els.map((el) => {
      const style = getComputedStyle(el);
      const fgRaw = this.parseColor(style.color);
      const bg = this.effectiveBg(el);
      const fg = fgRaw ? (fgRaw.a < 1 ? this.blend(fgRaw, bg) : fgRaw) : null;
      const ratio = fg ? this.contrast(fg, bg) : 0;
      const rect = el.getBoundingClientRect();
      return {
        text: (el.textContent || '').trim().slice(0, 40),
        color: style.color,
        bg: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
        fontSize: parseFloat(style.fontSize) || 16,
        fontWeight: parseInt(style.fontWeight, 10) || 400,
        ratio: Number(ratio.toFixed(2)),
        visible: rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none',
      };
    });
  },
  auditImages() {
    return Array.from(document.querySelectorAll('img')).map((img) => {
      const r = img.getBoundingClientRect();
      const s = getComputedStyle(img);
      return {
        src: img.getAttribute('src') || '',
        alt: img.getAttribute('alt') || '',
        className: img.className || '',
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        rectWidth: Math.round(r.width),
        rectHeight: Math.round(r.height),
        display: s.display,
        visibility: s.visibility,
        opacity: s.opacity,
      };
    });
  },
  isSingleLine(el) {
    if (!el) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    if (rects.length <= 1) return true;
    const firstTop = rects[0].top;
    return rects.every((r) => Math.abs(r.top - firstTop) < 4);
  },
  rectsOverlap(a, b, pad = 0) {
    if (!a || !b || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
    return !(
      a.right <= b.left + pad ||
      a.left >= b.right - pad ||
      a.bottom <= b.top + pad ||
      a.top >= b.bottom - pad
    );
  },
};
"""


def attach_error_listeners(page: Any, base_url: str, page_errors: list[str], console_errors: list[str], bad_responses: list[str]) -> None:
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    def on_console(msg: Any) -> None:
        if msg.type == "error":
            text = msg.text
            # Ignore external network blocks if offline, but still record any same-origin or JS error
            console_errors.append(text)

    def on_response(resp: Any) -> None:
        if resp.status >= 400:
            url = resp.url
            if url.startswith(base_url):
                bad_responses.append(f"{resp.status} {url}")

    page.on("console", on_console)
    page.on("response", on_response)


def check_entry_gate_and_loader(suite: CheckSuite, browser: Any, base_url: str, screenshots_dir: Path | None) -> None:
    for width, height in [(1440, 900), (390, 844)]:
        context = browser.new_context(viewport={"width": width, "height": height})
        page = context.new_page()
        page_errors: list[str] = []
        console_errors: list[str] = []
        bad_responses: list[str] = []
        attach_error_listeners(page, base_url, page_errors, console_errors, bad_responses)

        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        page.add_script_tag(content=JS_HELPERS)

        # Wait for #pageLoader to hide/remove (<= 3.5s)
        loader_hidden = False
        deadline = time.monotonic() + 4.0
        while time.monotonic() < deadline:
            state = page.evaluate(
                """() => {
                  const el = document.getElementById('pageLoader');
                  return !el || el.classList.contains('is-hidden') || getComputedStyle(el).opacity === '0';
                }"""
            )
            if state:
                loader_hidden = True
                break
            page.wait_for_timeout(100)

        suite.check(loader_hidden, f"PageLoader dismisses ({width}x{height})", "PageLoader remained visible > 4s")

        # Entry gate must be open on fresh session (allow brief async onAuthStateChanged settle)
        gate_open = False
        gate_deadline = time.monotonic() + 2.5
        while time.monotonic() < gate_deadline:
            gate_open = page.evaluate(
                """() => {
                  const g = document.getElementById('entryGate');
                  return Boolean(g && !g.classList.contains('is-dismissed') && getComputedStyle(g).visibility !== 'hidden');
                }"""
            )
            if gate_open:
                break
            page.wait_for_timeout(100)
        suite.check(gate_open, f"Welcome modal open on fresh session ({width}x{height})", "#entryGate did not open")

        # Wait for Welcome modal fade-in / entrance animation to settle before capture
        page.wait_for_timeout(550)

        # Check dual-lockup logos
        logos = page.evaluate(
            """() => Array.from(document.querySelectorAll('#entryGate .dual-lockup img')).map((img) => {
              const r = img.getBoundingClientRect();
              return {
                src: img.getAttribute('src'),
                complete: img.complete,
                naturalWidth: img.naturalWidth,
                width: Math.round(r.width),
                height: Math.round(r.height),
              };
            })"""
        )
        suite.check(
            len(logos) == 2 and all(l["complete"] and l["naturalWidth"] > 0 and l["width"] >= 40 and l["height"] >= 40 for l in logos),
            f"Welcome modal dual logos loaded ({width}x{height})",
            f"Logos state: {logos}",
            f"{logos}",
        )

        # Verify #dialogDescription is not using dark-mode-leaked low-contrast grey in light mode
        desc_contrast = page.evaluate("window.__sslgAudit.measureElementContrast('#dialogDescription')")
        if desc_contrast:
            dc = desc_contrast[0]
            suite.check(
                dc["ratio"] >= 4.5,
                f"Welcome modal #dialogDescription contrast >= 4.5 ({width}x{height})",
                f"Got {dc}",
                f"{dc['ratio']}:1",
            )

        if screenshots_dir:
            page.screenshot(path=str(screenshots_dir / f"welcome-modal-{width}.png"))

        # Interactive role flows inside Welcome modal
        page.click('#entryGate .choice-card.student')
        page.wait_for_selector("#loginTitle", state="visible")
        login_h2_size = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#loginTitle')).fontSize)")

        page.click('#entryGate .login-view .form-switch')
        page.wait_for_selector("#registerTitle", state="visible")
        reg_h2_size = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#registerTitle')).fontSize)")
        suite.check(
            abs(reg_h2_size - login_h2_size) <= 2.0,
            f"Register heading scale matches Login heading ({width}x{height})",
            f"login h2={login_h2_size}px vs register h2={reg_h2_size}px",
        )

        # On mobile register view, verify submit button can be scrolled into view cleanly
        submit_btn = page.locator("#entryGate .register-view .login-submit")
        submit_btn.scroll_into_view_if_needed()
        box = submit_btn.bounding_box()
        suite.check(
            box is not None and box["height"] > 20 and (box["y"] + box["height"]) <= height + 2,
            f"Register submit button reachable ({width}x{height})",
            f"Submit button box={box}, viewportHeight={height}",
        )

        # "Already registered? Login instead" switches back to login
        page.click('#entryGate .register-view .form-switch')
        page.wait_for_selector("#loginTitle", state="visible")
        page.click('#entryGate .login-view .login-back')
        page.wait_for_selector("#dialogTitle", state="visible")

        # Mandatory first-entry Escape must NOT dismiss gate
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        still_open = page.evaluate("!document.getElementById('entryGate').classList.contains('is-dismissed')")
        suite.check(still_open, f"Mandatory Welcome modal stays open on Escape ({width}x{height})", "Escape dismissed mandatory gate")

        # Continue as Guest -> dismissed + inert + toast
        page.click('#entryGate .choice-card.guest')
        page.wait_for_timeout(200)
        dismiss_info = page.evaluate(
            """() => {
              const g = document.getElementById('entryGate');
              const t = document.getElementById('guestToast');
              return {
                dismissed: g.classList.contains('is-dismissed'),
                inert: Boolean(g.inert || g.hasAttribute('inert')),
                toastVisible: Boolean(t && t.classList.contains('is-visible')),
              };
            }"""
        )
        suite.check(
            dismiss_info["dismissed"] and dismiss_info["inert"] and dismiss_info["toastVisible"],
            f"Continue as Guest dismisses gate with inert + toast ({width}x{height})",
            f"Got {dismiss_info}",
        )

        # Reopen via header Student Login button (verify on both desktop and mobile)
        page.click("header .student-login-link")
        page.wait_for_selector("#loginTitle", state="visible")

        # Escape MUST dismiss the gate when reopened via header button (gateDismissible=true)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        dismissed_on_esc = page.evaluate(
            "() => document.getElementById('entryGate').classList.contains('is-dismissed')"
        )
        suite.check(
            dismissed_on_esc,
            f"Reopened Welcome modal dismisses on Escape ({width}x{height})",
            "Escape did not dismiss reopened dismissible gate",
        )

        # Reopen again and navigate to Admin login via Welcome modal card
        page.click("header .student-login-link")
        page.wait_for_selector("#loginTitle", state="visible")
        page.click("#entryGate .login-view .login-back")
        page.wait_for_selector("#dialogTitle", state="visible")
        page.click('#entryGate .choice-card.admin')
        page.wait_for_url("**/admin/login")
        suite.check(
            "/admin/login" in page.url,
            f"Welcome modal Login as Admin navigates to /admin/login ({width}x{height})",
            f"url={page.url}",
        )

        suite.check(not page_errors, f"Entry flow zero uncaught pageerror ({width}x{height})", f"{page_errors}")
        suite.check(not bad_responses, f"Entry flow zero 4xx/5xx local assets ({width}x{height})", f"{bad_responses}")
        if console_errors:
            local_errs = [
                e for e in console_errors
                if any(tok in e.lower() for tok in ("127.0.0.1", "typeerror", "referenceerror", "syntaxerror", "rangeerror", "uncaught", "firebase", "firestore", "auth/"))
            ]
            if local_errs:
                suite.fail(f"Entry flow console errors ({width}x{height})", f"{local_errs}")
            else:
                suite.warn(f"Entry flow external console errors ({width}x{height})", f"{console_errors}")
        else:
            suite.ok(f"Entry flow zero console errors ({width}x{height})")

        context.close()


def check_home_viewport_and_theme(
    suite: CheckSuite,
    browser: Any,
    base_url: str,
    width: int,
    height: int,
    theme: str,
    screenshots_dir: Path | None,
) -> None:
    label = f"{width}x{height} {theme}"
    context = browser.new_context(viewport={"width": width, "height": height})
    page = context.new_page()
    page_errors: list[str] = []
    console_errors: list[str] = []
    bad_responses: list[str] = []
    attach_error_listeners(page, base_url, page_errors, console_errors, bad_responses)

    page.add_init_script(
        f"""
        sessionStorage.setItem('sslg_gate_dismissed', '1');
        localStorage.setItem('theme', '{theme}');
        """
    )

    page.goto(f"{base_url}/", wait_until="load")
    page.add_script_tag(content=JS_HELPERS)
    # Wait for PageLoader to dismiss and typing effect to populate
    page.wait_for_function(
        """() => {
          const el = document.getElementById('pageLoader');
          return !el || el.classList.contains('is-hidden') || getComputedStyle(el).opacity === '0';
        }""",
        timeout=5000,
    )
    page.wait_for_timeout(450)

    is_dark = page.evaluate("document.body.classList.contains('dark')")
    suite.check(
        is_dark == (theme == "dark"),
        f"Theme applied on load ({label})",
        f"body.dark={is_dark}, expected {theme == 'dark'}",
    )

    # 1. Horizontal overflow
    overflow = page.evaluate(
        "({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth })"
    )
    suite.check(
        overflow["scrollWidth"] <= overflow["clientWidth"],
        f"Zero horizontal overflow ({label})",
        f"scrollWidth={overflow['scrollWidth']} > clientWidth={overflow['clientWidth']}",
    )

    # 2. Navbar & Header layout + Mobile drawer
    nav_audit = page.evaluate(
        """() => {
          const vw = document.documentElement.clientWidth;
          const header = document.getElementById('header');
          const brand = document.querySelector('.brand');
          const brandH1 = document.querySelector('.brand-text h1');
          const brandSpan = document.querySelector('.brand-text span');
          const nav = document.getElementById('navbar');
          const actions = document.querySelector('.nav-actions');
          const toggle = document.getElementById('menu-toggle');
          const toggleVisible = toggle && getComputedStyle(toggle).display !== 'none';
          const headerRect = header.getBoundingClientRect();
          const brandRect = brand.getBoundingClientRect();
          const brandH1Rect = brandH1 ? brandH1.getBoundingClientRect() : brandRect;
          const navRect = nav.getBoundingClientRect();
          const actionsRect = actions.getBoundingClientRect();

          const clippedItems = [];
          for (const el of header.querySelectorAll('a, button')) {
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden') continue;
            // Skip hidden drawer links when mobile drawer is closed
            if (toggleVisible && el.closest('#navbar') && !nav.classList.contains('active')) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.left < -1 || r.right > vw + 1) {
              clippedItems.push({ text: (el.textContent || el.id || el.className).trim(), left: r.left, right: r.right, vw });
            }
          }

          return {
            toggleVisible,
            headerHeight: Math.round(headerRect.height),
            brandH1SingleLine: window.__sslgAudit.isSingleLine(brandH1),
            brandSpanSingleLine: window.__sslgAudit.isSingleLine(brandSpan),
            brandNavOverlap: !toggleVisible && window.__sslgAudit.rectsOverlap(brandRect, navRect),
            navActionsOverlap: !toggleVisible && window.__sslgAudit.rectsOverlap(navRect, actionsRect),
            brandActionsOverlap: window.__sslgAudit.rectsOverlap(brandRect, actionsRect) || window.__sslgAudit.rectsOverlap(brandH1Rect, actionsRect),
            brandNavGap: !toggleVisible ? Math.round(navRect.left - brandRect.right) : null,
            navActionsGap: !toggleVisible ? Math.round(actionsRect.left - navRect.right) : null,
            brandActionsGap: Math.round(actionsRect.left - brandH1Rect.right),
            clippedItems,
          };
        }"""
    )

    suite.check(
        not nav_audit["clippedItems"],
        f"Header items inside viewport ({label})",
        f"Clipped header items: {nav_audit['clippedItems']}",
    )
    suite.check(
        not nav_audit["brandActionsOverlap"],
        f"Brand & nav-actions zero overlap ({label})",
        f"Brand/h1 overlaps .nav-actions (gap={nav_audit['brandActionsGap']}px)",
        f"gap={nav_audit['brandActionsGap']}px",
    )

    if not nav_audit["toggleVisible"]:
        suite.check(
            nav_audit["brandH1SingleLine"] and nav_audit["brandSpanSingleLine"],
            f"Desktop .brand-text single-line ({label})",
            f"h1Single={nav_audit['brandH1SingleLine']}, spanSingle={nav_audit['brandSpanSingleLine']}",
        )
        suite.check(
            not nav_audit["brandNavOverlap"] and not nav_audit["navActionsOverlap"] and (nav_audit["brandNavGap"] or 0) >= 8 and (nav_audit["navActionsGap"] or 0) >= 8,
            f"Desktop header brand/nav/actions spacing >= 8px ({label})",
            f"brandNav={nav_audit['brandNavOverlap']}, navActions={nav_audit['navActionsOverlap']}, gaps=({nav_audit['brandNavGap']}px, {nav_audit['navActionsGap']}px)",
            f"gaps={nav_audit['brandNavGap']}px/{nav_audit['navActionsGap']}px",
        )
    else:
        # Mobile/tablet drawer check
        toggle_init = page.evaluate(
            """() => {
              const btn = document.getElementById('menu-toggle');
              const icon = btn.querySelector('i');
              return {
                expanded: btn.getAttribute('aria-expanded'),
                hasBars: icon ? icon.classList.contains('fa-bars') : false,
              };
            }"""
        )
        suite.check(
            toggle_init["expanded"] == "false" and toggle_init["hasBars"],
            f"Mobile menu button initial state ({label})",
            f"Got {toggle_init}",
        )
        page.click("#menu-toggle")
        page.wait_for_timeout(250)
        drawer_open = page.evaluate(
            """() => {
              const btn = document.getElementById('menu-toggle');
              const icon = btn.querySelector('i');
              const nav = document.getElementById('navbar');
              const links = window.__sslgAudit.measureElementContrast('#navbar a');
              const brandContrast = window.__sslgAudit.measureElementContrast('.brand-text h1, .brand-text span');
              return {
                active: nav.classList.contains('active'),
                expanded: btn.getAttribute('aria-expanded'),
                hasXmark: icon ? icon.classList.contains('fa-xmark') : false,
                links,
                brandContrast,
              };
            }"""
        )
        suite.check(
            drawer_open["active"] and drawer_open["expanded"] == "true" and drawer_open["hasXmark"],
            f"Mobile menu opens with fa-xmark & aria-expanded=true ({label})",
            f"Got active={drawer_open['active']}, expanded={drawer_open['expanded']}, xmark={drawer_open['hasXmark']}",
        )
        min_link_ratio = min((item["ratio"] for item in drawer_open["links"] if item["visible"]), default=0)
        suite.check(
            min_link_ratio >= 4.5,
            f"Mobile drawer link contrast >= 4.5 ({label})",
            f"Lowest contrast={min_link_ratio}: {drawer_open['links']}",
            f"min={min_link_ratio}:1",
        )
        min_brand_ratio = min((item["ratio"] for item in drawer_open["brandContrast"] if item["visible"]), default=0)
        suite.check(
            min_brand_ratio >= 3.0,
            f"Mobile header brand text contrast >= 3.0 ({label})",
            f"Brand contrast={drawer_open['brandContrast']}",
            f"min={min_brand_ratio}:1",
        )
        if screenshots_dir and width == 390:
            page.screenshot(path=str(screenshots_dir / f"mobile-drawer-{theme}.png"))

        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        closed_after_esc = page.evaluate(
            "() => !document.getElementById('navbar').classList.contains('active') && document.getElementById('menu-toggle').getAttribute('aria-expanded') === 'false'"
        )
        suite.check(
            closed_after_esc,
            f"Mobile drawer closes on Escape ({label})",
            "Drawer did not close on Escape",
        )

    # 3. Hero layout & dots clearance
    hero_audit = page.evaluate(
        """() => {
          const hero = document.querySelector('.hero');
          const content = document.querySelector('.hero-content');
          const subtitle = document.querySelector('.hero-subtitle');
          const typing = document.getElementById('typing-text');
          const dots = document.querySelector('.hero-dots');
          const slider = document.querySelector('.hero-slider');
          const heroAfter = getComputedStyle(hero, '::after');
          const h = hero.getBoundingClientRect();
          const c = content.getBoundingClientRect();
          const s = subtitle.getBoundingClientRect();
          const t = typing.getBoundingClientRect();
          const d = dots.getBoundingClientRect();
          const lowestTextBottom = Math.max(s.bottom, t.bottom);
          return {
            heroTop: Math.round(h.top),
            heroBottom: Math.round(h.bottom),
            contentTop: Math.round(c.top),
            contentBottom: Math.round(c.bottom),
            subtitleBottom: Math.round(s.bottom),
            typingBottom: Math.round(t.bottom),
            typingText: typing.textContent,
            dotsTop: Math.round(d.top),
            clearance: Math.round(d.top - lowestTextBottom),
            sliderBg: getComputedStyle(slider).backgroundColor,
            heroAfterFilter: heroAfter.filter,
            heroAfterBorderRadius: heroAfter.borderRadius,
          };
        }"""
    )
    suite.check(
        hero_audit["clearance"] >= 12,
        f"Hero dots >= 12px below subtitle & typing-text ({label})",
        f"clearance={hero_audit['clearance']}px (dotsTop={hero_audit['dotsTop']}, subtitleBottom={hero_audit['subtitleBottom']}, typingBottom={hero_audit['typingBottom']})",
        f"{hero_audit['clearance']}px",
    )
    suite.check(
        hero_audit["contentTop"] >= hero_audit["heroTop"] - 2 and hero_audit["contentBottom"] <= hero_audit["heroBottom"] + 2,
        f"Hero content not clipped ({label})",
        f"hero=[{hero_audit['heroTop']}, {hero_audit['heroBottom']}], content=[{hero_audit['contentTop']}, {hero_audit['contentBottom']}]",
    )
    suite.check(
        hero_audit["sliderBg"] not in ("rgba(0, 0, 0, 0)", "transparent"),
        f"Hero slider has fallback background ({label})",
        f"sliderBg={hero_audit['sliderBg']}",
    )
    suite.check(
        hero_audit["heroAfterFilter"] == "none" and hero_audit["heroAfterBorderRadius"] == "0px",
        f"Hero ::after does not inherit section::after blur/radius ({label})",
        f"filter={hero_audit['heroAfterFilter']}, borderRadius={hero_audit['heroAfterBorderRadius']}",
    )

    if screenshots_dir and width in (1440, 1366, 1024, 390):
        # Wait for any in-flight slide crossfade (1.2s) to finish before capture
        page.wait_for_function(
            """() => {
              const s = document.querySelector('.hero-slider .slide.active');
              return s && s.complete && s.naturalWidth > 0 && parseFloat(getComputedStyle(s).opacity) >= 0.85;
            }""",
            timeout=2500,
        )
        active_slide = page.evaluate(
            """() => {
              const slides = Array.from(document.querySelectorAll('.hero-slider .slide'));
              const idx = slides.findIndex((s) => s.classList.contains('active'));
              const active = slides[idx];
              if (!active) return null;
              return {
                index: idx,
                src: active.getAttribute('src') || '',
                complete: active.complete,
                naturalWidth: active.naturalWidth,
                opacity: parseFloat(getComputedStyle(active).opacity) || 0,
              };
            }"""
        )
        suite.check(
            active_slide is not None
            and active_slide["complete"]
            and active_slide["naturalWidth"] > 0
            and active_slide["opacity"] >= 0.85,
            f"Hero active slide visible before screenshot ({label})",
            f"active_slide={active_slide}",
            f"slide={active_slide['index'] + 1 if active_slide else '?'} ({active_slide['src'] if active_slide else ''}, opacity={active_slide['opacity'] if active_slide else 0})",
        )
        page.screenshot(path=str(screenshots_dir / f"home-hero-{width}-{theme}.png"))

    # 4. Carousel controls (arrows + dots on 1440 light; dots on 390 dark where arrows are hidden)
    if width == 1440 and theme == "light":
        page.click(".hero-dots .dot:nth-child(1)")
        page.wait_for_timeout(120)
        page.click(".hero-arrow.next")
        page.wait_for_timeout(150)
        idx1 = page.evaluate("Array.from(document.querySelectorAll('.hero-slider .slide')).findIndex(s => s.classList.contains('active'))")
        suite.check(idx1 == 1, f"Hero next arrow advances to slide 2 ({label})", f"active slide index={idx1}")

        page.click(".hero-dots .dot:nth-child(3)")
        page.wait_for_timeout(150)
        idx2 = page.evaluate("Array.from(document.querySelectorAll('.hero-slider .slide')).findIndex(s => s.classList.contains('active'))")
        suite.check(idx2 == 2, f"Hero dot 3 activates slide 3 ({label})", f"active slide index={idx2}")

        page.click(".hero-arrow.prev")
        page.wait_for_timeout(150)
        idx_back = page.evaluate("Array.from(document.querySelectorAll('.hero-slider .slide')).findIndex(s => s.classList.contains('active'))")
        suite.check(idx_back == 1, f"Hero prev arrow goes back to slide 2 ({label})", f"active slide index={idx_back}")
    elif width == 390 and theme == "dark":
        page.click(".hero-dots .dot:nth-child(2)")
        page.wait_for_timeout(150)
        idx1 = page.evaluate("Array.from(document.querySelectorAll('.hero-slider .slide')).findIndex(s => s.classList.contains('active'))")
        suite.check(idx1 == 1, f"Hero dot 2 activates slide 2 ({label})", f"active slide index={idx1}")

        page.click(".hero-dots .dot:nth-child(3)")
        page.wait_for_timeout(150)
        idx2 = page.evaluate("Array.from(document.querySelectorAll('.hero-slider .slide')).findIndex(s => s.classList.contains('active'))")
        suite.check(idx2 == 2, f"Hero dot 3 activates slide 3 ({label})", f"active slide index={idx2}")

    # 5. Scroll page & check all images loaded
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(450)
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(150)

    imgs = page.evaluate("window.__sslgAudit.auditImages()")
    broken_imgs = [i for i in imgs if not i["complete"] or i["naturalWidth"] <= 0]
    suite.check(
        len(imgs) >= 12 and not broken_imgs,
        f"All {len(imgs)} images loaded on / ({label})",
        f"Broken images: {broken_imgs}",
    )

    # 6. Dark mode contrast & transition checks on /
    if theme == "dark":
        if width in (1440, 390):
            contrast_targets = [
                (".brand-text h1", 3.0),
                (".mvv-card h3", 4.5),
                (".project-content h3", 4.5),
                (".officer-card h3", 4.5),
                (".stat-card h2", 3.0),
                (".stat-card p", 4.5),
                (".president-content h2", 3.0),
                (".student-login-link", 4.5),
                (".admin-login-link", 4.5),
                (".contact-card a", 4.5),
                ("footer a", 4.5),
            ]
            for sel, min_ratio in contrast_targets:
                results = page.evaluate(f"window.__sslgAudit.measureElementContrast({json.dumps(sel)})")
                visible_results = [r for r in results if r["visible"]]
                if visible_results:
                    worst = min(visible_results, key=lambda r: r["ratio"])
                    suite.check(
                        worst["ratio"] >= min_ratio,
                        f"Dark mode contrast {sel} >= {min_ratio} ({label})",
                        f"Worst={worst}",
                        f"min={worst['ratio']}:1",
                    )

        # Verify .stat-card transitionProperty does not delay background-color ("all")
        stat_transitions = page.evaluate(
            """() => Array.from(document.querySelectorAll('.stat-card')).map(el => getComputedStyle(el).transitionProperty)"""
        )
        has_all_transition = any("all" in t for t in stat_transitions)
        suite.check(
            not has_all_transition,
            f".stat-card transitionProperty excludes 'all' ({label})",
            f"Found 'all' in transitionProperty: {stat_transitions}",
        )

        # Toggle theme via #themeToggle button and verify immediate toggle to light & back
        if width == 1440:
            page.click("#themeToggle")
            page.wait_for_timeout(100)
            toggled_light = page.evaluate("!document.body.classList.contains('dark')")
            page.click("#themeToggle")
            page.wait_for_timeout(100)
            toggled_back = page.evaluate("document.body.classList.contains('dark')")
            suite.check(
                toggled_light and toggled_back,
                "Header #themeToggle switches dark <-> light cleanly",
                f"toggled_light={toggled_light}, toggled_back={toggled_back}",
            )

            # Verify React Router Link navigation from navbar
            page.click('#navbar a[href="/officers"]')
            page.wait_for_url("**/officers")
            suite.check(
                "/officers" in page.url,
                "Navbar <Link> navigates to /officers",
                f"url={page.url}",
            )

    suite.check(not page_errors, f"Home zero uncaught pageerror ({label})", f"{page_errors}")
    suite.check(not bad_responses, f"Home zero 4xx/5xx local assets ({label})", f"{bad_responses}")
    if console_errors:
        local_errs = [
            e for e in console_errors
            if any(tok in e.lower() for tok in ("127.0.0.1", "typeerror", "referenceerror", "syntaxerror", "rangeerror", "uncaught", "firebase", "firestore", "auth/"))
        ]
        if local_errs:
            suite.fail(f"Home console errors ({label})", f"{local_errs}")
        else:
            suite.warn(f"Home external console errors ({label})", f"{console_errors}")
    else:
        suite.ok(f"Home zero console errors ({label})")

    context.close()


def check_secondary_routes_and_scoping(suite: CheckSuite, browser: Any, base_url: str, screenshots_dir: Path | None) -> None:
    secondary_routes = ["/officers", "/announcements", "/resolutions", "/feedback", "/admin/login"]

    for width, height in [(1440, 900), (1024, 768), (390, 844)]:
        for theme in ["light", "dark"]:
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            page_errors: list[str] = []
            console_errors: list[str] = []
            bad_responses: list[str] = []
            attach_error_listeners(page, base_url, page_errors, console_errors, bad_responses)

            page.add_init_script(
                f"""
                sessionStorage.setItem('sslg_gate_dismissed', '1');
                localStorage.setItem('theme', '{theme}');
                """
            )

            for route in secondary_routes:
                label = f"{route} {width}x{height} {theme}"
                page.goto(f"{base_url}{route}", wait_until="load")
                page.add_script_tag(content=JS_HELPERS)
                page.wait_for_timeout(500)

                overflow = page.evaluate(
                    "({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth })"
                )
                suite.check(
                    overflow["scrollWidth"] <= overflow["clientWidth"],
                    f"Zero horizontal overflow ({label})",
                    f"scrollWidth={overflow['scrollWidth']} > clientWidth={overflow['clientWidth']}",
                )

                imgs = page.evaluate("window.__sslgAudit.auditImages()")
                broken = [i for i in imgs if not i["complete"] or i["naturalWidth"] <= 0]
                suite.check(
                    not broken,
                    f"All images loaded ({label})",
                    f"Broken images: {broken}",
                    f"{len(imgs)} imgs",
                )

                # CSS Scoping checks
                if route == "/resolutions" and width == 1440 and theme == "light":
                    res_style = page.evaluate(
                        """() => {
                          const s = document.querySelector('.resolutions-section');
                          const cs = getComputedStyle(s);
                          const before = getComputedStyle(s, '::before');
                          return {
                            paddingTop: cs.paddingTop,
                            paddingBottom: cs.paddingBottom,
                            beforeContent: before.content,
                          };
                        }"""
                    )
                    suite.check(
                        res_style["paddingTop"] == "0px" and res_style["paddingBottom"] == "0px" and res_style["beforeContent"] == "none",
                        "CSS scoping on /resolutions (no home.css leak)",
                        f"Leaked styles on .resolutions-section: {res_style}",
                    )

                if route == "/announcements" and width == 1440 and theme == "light":
                    ann_style = page.evaluate(
                        """() => {
                          const s = document.querySelector('.feed-section');
                          const cs = getComputedStyle(s);
                          return { paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom };
                        }"""
                    )
                    suite.check(
                        ann_style["paddingTop"] == "0px" and ann_style["paddingBottom"] == "0px",
                        "CSS scoping on /announcements (no home.css leak)",
                        f"Leaked styles on .feed-section: {ann_style}",
                    )

                # Dark mode contrast checks on secondary pages
                if theme == "dark" and width == 1440:
                    if route == "/resolutions":
                        res_contrast = page.evaluate("window.__sslgAudit.measureElementContrast('.resolution-meta span')")
                        vis = [r for r in res_contrast if r["visible"]]
                        if vis:
                            worst = min(vis, key=lambda r: r["ratio"])
                            suite.check(worst["ratio"] >= 4.5, "Dark mode /resolutions .resolution-meta span contrast >= 4.5", f"Worst={worst}", f"min={worst['ratio']}:1")

                    if route == "/feedback":
                        fb_contrast = page.evaluate("window.__sslgAudit.measureElementContrast('.feedback-intro h3, .feedback-form label')")
                        vis = [r for r in fb_contrast if r["visible"]]
                        if vis:
                            worst = min(vis, key=lambda r: r["ratio"])
                            suite.check(worst["ratio"] >= 4.5, "Dark mode /feedback heading & label contrast >= 4.5", f"Worst={worst}")

                    if route == "/admin/login":
                        adm_contrast = page.evaluate(
                            """() => ({
                              btn: window.__sslgAudit.measureElementContrast('.admin-theme-toggle'),
                              h1: window.__sslgAudit.measureElementContrast('.admin-login-card h1'),
                            })"""
                        )
                        if adm_contrast["btn"]:
                            b = adm_contrast["btn"][0]
                            suite.check(b["ratio"] >= 3.0, "Dark mode /admin/login .admin-theme-toggle contrast >= 3.0", f"Got {b}")
                        if adm_contrast["h1"]:
                            h = adm_contrast["h1"][0]
                            suite.check(h["ratio"] >= 3.0, "Dark mode /admin/login h1 contrast >= 3.0", f"Got {h}")

                        # Toggle theme on /admin/login
                        page.click(".admin-theme-toggle")
                        page.wait_for_timeout(100)
                        toggled_light = page.evaluate("!document.body.classList.contains('dark')")
                        page.click(".admin-theme-toggle")
                        page.wait_for_timeout(100)
                        toggled_back = page.evaluate("document.body.classList.contains('dark')")
                        suite.check(
                            toggled_light and toggled_back,
                            "/admin/login .admin-theme-toggle works",
                            f"toggled_light={toggled_light}, toggled_back={toggled_back}",
                        )

                if screenshots_dir and width == 1440 and theme == "dark" and route in ("/officers", "/resolutions", "/admin/login"):
                    safe = route.strip("/").replace("/", "-")
                    page.screenshot(path=str(screenshots_dir / f"{safe}-1440-dark.png"))

            # Unauthenticated protected route redirects
            if width == 1440 and theme == "light":
                page.goto(f"{base_url}/student-dashboard", wait_until="load")
                page.wait_for_timeout(700)
                suite.check(
                    page.url.rstrip("/") == base_url.rstrip("/"),
                    "Unauthenticated /student-dashboard redirects to /",
                    f"url={page.url}",
                )

                page.goto(f"{base_url}/admin/dashboard", wait_until="load")
                page.wait_for_timeout(700)
                suite.check(
                    "/admin/login" in page.url,
                    "Unauthenticated /admin/dashboard redirects to /admin/login",
                    f"url={page.url}",
                )

            suite.check(not page_errors, f"Secondary routes zero pageerror ({width}x{height} {theme})", f"{page_errors}")
            suite.check(not bad_responses, f"Secondary routes zero 4xx/5xx local assets ({width}x{height} {theme})", f"{bad_responses}")
            if console_errors:
                local_errs = [
                    e for e in console_errors
                    if any(tok in e.lower() for tok in ("127.0.0.1", "typeerror", "referenceerror", "syntaxerror", "rangeerror", "uncaught", "firebase", "firestore", "auth/"))
                ]
                if local_errs:
                    suite.fail(f"Secondary routes console errors ({width}x{height} {theme})", f"{local_errs}")
                else:
                    suite.warn(f"Secondary routes external console errors ({width}x{height} {theme})", f"{console_errors}")
            else:
                suite.ok(f"Secondary routes zero console errors ({width}x{height} {theme})")

            context.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Black-box acceptance test suite for INHS SSLG StudentSphere")
    parser.add_argument("--skip-build", action="store_true", help="Skip npm run lint and npm run build")
    parser.add_argument("--verbose", action="store_true", help="Print passed checks as well as failures")
    parser.add_argument("--output-json", type=str, default="", help="Write JSON summary to the given file path")
    parser.add_argument("--screenshots-dir", type=str, default="", help="Optional directory for verification screenshots")
    args = parser.parse_args()

    suite = CheckSuite()
    check_build_and_static(suite, skip_build=args.skip_build)

    if not DIST_DIR.is_dir() or not (DIST_DIR / "index.html").is_file():
        print("FAIL: dist/index.html not available; aborting browser checks.", file=sys.stderr)
        return 1

    screenshots_dir: Path | None = None
    if args.screenshots_dir:
        screenshots_dir = Path(args.screenshots_dir)
        screenshots_dir.mkdir(parents=True, exist_ok=True)

    server, port = start_spa_server(DIST_DIR)
    base_url = f"http://127.0.0.1:{port}"
    try:
        check_http_spa_and_assets(suite, base_url)
        exe_path = find_browser_executable()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=exe_path, headless=True)
            try:
                check_entry_gate_and_loader(suite, browser, base_url, screenshots_dir)
                for width, height in VIEWPORTS:
                    for theme in ("light", "dark"):
                        check_home_viewport_and_theme(
                            suite, browser, base_url, width, height, theme, screenshots_dir
                        )
                check_secondary_routes_and_scoping(suite, browser, base_url, screenshots_dir)
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    summary = {
        "passed_count": len(suite.passed),
        "failed_count": len(suite.failed),
        "warnings_count": len(suite.warnings),
        "passed": suite.passed,
        "failed": suite.failed,
        "warnings": suite.warnings,
    }

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print(f"\n=== Verification Summary: {len(suite.passed)} passed, {len(suite.failed)} failed, {len(suite.warnings)} warnings ===")
    if args.verbose:
        for item in suite.passed:
            print(f"  [PASS] {item}")
    for item in suite.warnings:
        print(f"  [WARN] {item}")
    for item in suite.failed:
        print(f"  [FAIL] {item}")

    return 0 if not suite.failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
