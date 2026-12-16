import { useEffect, useState } from 'react';

export default function PageLoader() {
  const [hidden, setHidden] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    document.body.classList.add('loading');
    const hideTimer = window.setTimeout(() => {
      setHidden(true);
      document.body.classList.remove('loading');
    }, 750);

    const removeTimer = window.setTimeout(() => {
      setRemoved(true);
    }, 1350);

    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(removeTimer);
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
        <img src="/assets/logos/sslg-logo.png" alt="SSLG logo" />
      </div>
      <div className="loader-spinner" aria-hidden="true"></div>
      <p>Loading INHS SSLG</p>
    </div>
  );
}
