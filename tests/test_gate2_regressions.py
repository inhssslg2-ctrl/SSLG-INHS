#!/usr/bin/env python3
"""
Gate 2 regression tests for newly discovered edge-case failures in INHS SSLG StudentSphere:
  1. Dark-mode `.brand-text h1` contrast (#004AAD on #0f172a -> 2.2:1).
  2. Intermediate desktop header clipping (`1025px–1105px` Admin Login & #themeToggle clipped off-screen).
  3. Mobile header `.brand-text h1` overlapping `.nav-actions` at `390x844` and `320x640`.
  4. `/announcements` horizontal overflow (`380 > 320`) at `320x640` due to oversized `.section-header h2`.

Usage:
  python tests/test_gate2_regressions.py [--vite-dev]
"""

from __future__ import annotations

import argparse
import functools
import http.server
import os
import socket
import socketserver
import subprocess
import sys
import time
import threading
import urllib.request
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT_DIR / "dist"

CHROME_CANDIDATES = [
    os.environ.get("PW_EXECUTABLE", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


class SpaHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, directory: str, **kwargs: Any) -> None:
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def do_GET(self) -> None:  # noqa: N802
        req_path = self.path.split("?", 1)[0].split("#", 1)[0]
        rel = req_path.lstrip("/")
        root_resolved = Path(self.directory).resolve()
        target = (root_resolved / rel).resolve()
        if root_resolved not in target.parents and target != root_resolved:
            self.send_error(403)
            return
        if target.is_file():
            super().do_GET()
            return
        if req_path.startswith("/assets/"):
            self.send_error(404)
            return
        data = (root_resolved / "index.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def find_browser() -> str:
    for p in CHROME_CANDIDATES:
        if p and Path(p).is_file():
            return p
    raise FileNotFoundError("No Chromium/Chrome/Edge executable found.")


def wait_for_server(url: str, timeout: float = 25.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception:
            pass
        time.sleep(0.25)
    raise TimeoutError(f"Server did not start at {url}")


def wait_ready(page: Any) -> None:
    page.wait_for_function(
        "() => { const l = document.getElementById('pageLoader'); return !l || l.classList.contains('is-hidden'); }",
        timeout=10000,
    )
    page.wait_for_timeout(250)


def run_regressions(base_url: str) -> list[str]:
    failures: list[str] = []
    exe = find_browser()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=exe, headless=True)
        ctx = browser.new_context(viewport={"width": 1366, "height": 768})
        page = ctx.new_page()
        page.add_init_script(
            "sessionStorage.setItem('sslg_gate_dismissed', '1'); localStorage.setItem('theme', 'dark');"
        )
        page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=30000)
        wait_ready(page)

        # 1. Dark-mode .brand-text h1 contrast >= 4.5
        brand_contrast = page.evaluate("""() => {
          const parse = (s) => {
            const m = (s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([0-9.]+))?\\)/);
            return m ? {r:+m[1], g:+m[2], b:+m[3], a: m[4]===undefined?1:+m[4]} : null;
          };
          const blend = (fg, bg) => ({r:Math.round(fg.r*fg.a+bg.r*(1-fg.a)), g:Math.round(fg.g*fg.a+bg.g*(1-fg.a)), b:Math.round(fg.b*fg.a+bg.b*(1-fg.a)), a:1});
          const effBg = (el) => {
            const ch = []; let cur = el;
            while (cur && cur.nodeType===1) { const bg = parse(getComputedStyle(cur).backgroundColor); if (bg && bg.a>0) ch.push(bg); cur = cur.parentElement; }
            let base = {r:17, g:24, b:39, a:1};
            for (let i=ch.length-1; i>=0; i--) base = blend(ch[i], base);
            return base;
          };
          const lum = (c) => { const f = v => { const s=v/255; return s<=0.03928 ? s/12.92 : Math.pow((s+0.055)/1.055, 2.4); }; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
          const ctr = (a,b) => { const l1=lum(a), l2=lum(b); return +((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2); };
          const h1 = document.querySelector('.brand-text h1');
          const st = getComputedStyle(h1);
          const fg = parse(st.color);
          const bg = effBg(h1);
          return { color: st.color, bg: `rgb(${bg.r},${bg.g},${bg.b})`, ratio: ctr(fg.a<1?blend(fg,bg):fg, bg) };
        }""")
        if brand_contrast["ratio"] < 4.5:
            failures.append(
                f"Dark mode .brand-text h1 contrast {brand_contrast['ratio']}:1 < 4.5:1 ({brand_contrast})"
            )

        # 2. Intermediate desktop widths (1025..1100) header items must stay inside viewport
        for vw in (1025, 1050, 1080, 1100):
            page.set_viewport_size({"width": vw, "height": 768})
            page.wait_for_timeout(120)
            clipped = page.evaluate("""(vw) => {
              const header = document.getElementById('header');
              const nav = document.getElementById('navbar');
              const toggle = document.getElementById('menu-toggle');
              const toggleVis = toggle && getComputedStyle(toggle).display !== 'none';
              const out = [];
              for (const el of header.querySelectorAll('a, button')) {
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden') continue;
                if (toggleVis && el.closest('#navbar') && !nav.classList.contains('active')) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                if (r.left < -1 || r.right > vw + 1) {
                  out.push({ el: (el.textContent || el.id || el.className).trim(), right: Math.round(r.right), vw });
                }
              }
              return out;
            }""", vw)
            if clipped:
                failures.append(f"Header clipping at {vw}x768: {clipped}")

        # 3. Mobile .brand-text h1 must not overlap .nav-actions at 390x844 and 320x640
        for mw, mh in ((390, 844), (320, 640)):
            page.set_viewport_size({"width": mw, "height": mh})
            page.wait_for_timeout(150)
            overlap = page.evaluate("""() => {
              const h1 = document.querySelector('.brand-text h1');
              const act = document.querySelector('.nav-actions').getBoundingClientRect();
              const h1St = getComputedStyle(h1);
              const rng = document.createRange();
              rng.selectNodeContents(h1);
              const txtRect = rng.getBoundingClientRect();
              const clippedOrWrapped = h1St.overflow === 'hidden' && h1St.textOverflow === 'ellipsis';
              return {
                txtRight: Math.round(txtRect.right),
                actLeft: Math.round(act.left),
                bleedsIntoActions: !clippedOrWrapped && txtRect.right > act.left + 1,
                clippedOrWrapped,
              };
            }""")
            if overlap["bleedsIntoActions"]:
                failures.append(
                    f"Mobile .brand-text h1 overlaps .nav-actions at {mw}x{mh}: {overlap}"
                )

        # 4. /announcements at 320x640 must have zero horizontal overflow
        page.set_viewport_size({"width": 320, "height": 640})
        page.goto(f"{base_url}/announcements", wait_until="domcontentloaded", timeout=30000)
        wait_ready(page)
        ov = page.evaluate(
            "({ sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth })"
        )
        if ov["sw"] > ov["vw"]:
            failures.append(f"/announcements horizontal overflow at 320x640: {ov['sw']} > {ov['vw']}")

        # 5. Logged-in .student-session header must not clip action buttons at 1121x768 / 1152x768
        page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=30000)
        wait_ready(page)
        page.evaluate("""() => {
          const btn = document.querySelector('.student-login-link');
          if (!btn) return;
          const wrap = document.createElement('div');
          wrap.className = 'student-session';
          wrap.innerHTML = `<a class="student-session-badge" href="/student-dashboard"><i class="fa-solid fa-user-check"></i><span><strong>Student</strong><small>Juan Dela Cruz · 2026-00123</small></span></a><button class="student-logout" type="button"><i class="fa-solid fa-right-from-bracket"></i><span>Sign out</span></button>`;
          btn.replaceWith(wrap);
        }""")
        for vw in (1121, 1152):
            page.set_viewport_size({"width": vw, "height": 768})
            page.wait_for_timeout(120)
            clipped = page.evaluate("""(vw) => {
              const header = document.getElementById('header');
              const nav = document.getElementById('navbar');
              const toggle = document.getElementById('menu-toggle');
              const toggleVis = toggle && getComputedStyle(toggle).display !== 'none';
              const out = [];
              for (const el of header.querySelectorAll('a, button')) {
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden') continue;
                if (toggleVis && el.closest('#navbar') && !nav.classList.contains('active')) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                if (r.left < -1 || r.right > vw + 1) {
                  out.push({ el: (el.textContent || el.id || el.className).trim(), right: Math.round(r.right), vw });
                }
              }
              return out;
            }""", vw)
            if clipped:
                failures.append(f"Logged-in .student-session header clipping at {vw}x768: {clipped}")

        ctx.close()
        browser.close()
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description="Gate 2 regression checks")
    parser.add_argument("--vite-dev", action="store_true", help="Run against Vite dev server instead of dist/")
    args = parser.parse_args()

    proc = None
    server = None
    try:
        if args.vite_dev:
            port = find_free_port()
            base_url = f"http://127.0.0.1:{port}"
            proc = subprocess.Popen(
                ["npx", "vite", "--port", str(port), "--host", "127.0.0.1", "--strictPort"],
                cwd=str(ROOT_DIR),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                shell=(os.name == "nt"),
            )
            wait_for_server(base_url)
        else:
            if not (DIST_DIR / "index.html").is_file():
                print("dist/index.html not found; pass --vite-dev or build dist/ first.", file=sys.stderr)
                return 2
            handler = functools.partial(SpaHandler, directory=str(DIST_DIR))
            server = ReusableTCPServer(("127.0.0.1", 0), handler)
            port = server.server_address[1]
            threading.Thread(target=server.serve_forever, daemon=True).start()
            base_url = f"http://127.0.0.1:{port}"

        failures = run_regressions(base_url)
        if failures:
            print(f"FAIL ({len(failures)} regressions detected):")
            for f in failures:
                print(f"  - {f}")
            return 1
        print("PASS: All Gate 2 regression checks passed.")
        return 0
    finally:
        if server is not None:
            server.shutdown()
            server.server_close()
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
            if os.name == "nt":
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)


if __name__ == "__main__":
    raise SystemExit(main())
