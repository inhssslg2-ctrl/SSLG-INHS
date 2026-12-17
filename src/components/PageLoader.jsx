import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';

const CRITICAL_IMAGES = [
  '/assets/logos/inhs-logo.png',
  '/assets/logos/sslg-logo.png',
];

const MIN_DISPLAY_MS = 450;
const MAX_WAIT_MS = 2500;
const FADE_DURATION_MS = 600;

export default function PageLoader() {
  const { authLoading } = useAuth();
  const [hidden, setHidden] = useState(false);
  const [removed, setRemoved] = useState(false);
  const authLoadingRef = useRef(authLoading);
  const onAuthReadyRef = useRef(null);

  useEffect(() => {
    authLoadingRef.current = authLoading;
    if (!authLoading && onAuthReadyRef.current) {
      const resolveAuth = onAuthReadyRef.current;
      onAuthReadyRef.current = null;
      resolveAuth();
    }
  }, [authLoading]);

  useEffect(() => {
    let cancelled = false;
    let didHide = false;
    let minTimer = null;
    let safetyTimer = null;
    let removeTimer = null;
    const cleanups = [];

    document.body.classList.add('loading');
    const startedAt = performance.now();

    const finishHide = () => {
      if (cancelled || didHide) return;
      didHide = true;

      if (minTimer !== null) window.clearTimeout(minTimer);
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      onAuthReadyRef.current = null;

      setHidden(true);
      document.body.classList.remove('loading');

      removeTimer = window.setTimeout(() => {
        if (!cancelled) {
          setRemoved(true);
        }
      }, FADE_DURATION_MS);
    };

    const waitForWindowLoad = () =>
      new Promise((resolve) => {
        if (document.readyState === 'complete') {
          resolve();
          return;
        }
        const onLoad = () => resolve();
        window.addEventListener('load', onLoad, { once: true });
        cleanups.push(() => window.removeEventListener('load', onLoad));
      });

    const waitForAuthReady = () =>
      new Promise((resolve) => {
        if (!authLoadingRef.current) {
          resolve();
          return;
        }
        onAuthReadyRef.current = resolve;
        cleanups.push(() => {
          if (onAuthReadyRef.current === resolve) {
            onAuthReadyRef.current = null;
          }
        });
      });

    const waitForImageDecode = (src) =>
      new Promise((resolve) => {
        const existingImg = document.querySelector(`img[src="${src}"]`);
        const img = existingImg || new window.Image();
        img.decoding = 'sync';

        const decodeAndResolve = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).finally(resolve);
          } else {
            resolve();
          }
        };

        if (img.complete) {
          if (img.naturalWidth > 0) {
            decodeAndResolve();
          } else {
            resolve();
          }
          return;
        }

        const onDone = () => {
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onDone);
          resolve();
        };
        const onLoad = () => {
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onDone);
          decodeAndResolve();
        };

        img.addEventListener('load', onLoad, { once: true });
        img.addEventListener('error', onDone, { once: true });
        cleanups.push(() => {
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onDone);
        });

        if (!existingImg) {
          img.src = src;
        }
      });

    safetyTimer = window.setTimeout(finishHide, MAX_WAIT_MS);

    Promise.all([
      waitForWindowLoad(),
      waitForAuthReady(),
      ...CRITICAL_IMAGES.map(waitForImageDecode),
    ]).then(() => {
      if (cancelled || didHide) return;
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, MIN_DISPLAY_MS - elapsed);
      minTimer = window.setTimeout(finishHide, remaining);
    });

    return () => {
      cancelled = true;
      if (minTimer !== null) window.clearTimeout(minTimer);
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      if (removeTimer !== null) window.clearTimeout(removeTimer);
      cleanups.forEach((fn) => fn());
      document.body.classList.remove('loading');
    };
  }, []);

  if (removed) return null;

  return (
    <div
      className={`page-loader${hidden ? ' is-hidden' : ''}`}
      id="pageLoader"
      role="status"
      aria-live="polite"
    >
      <div className="loader-brand">
        <img
          src="/assets/logos/sslg-logo.png"
          alt="SSLG logo"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
      </div>
      <div className="loader-spinner" aria-hidden="true"></div>
      <p>Loading INHS SSLG</p>
    </div>
  );
}
