import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { adminProfile, authLoading, loginAdmin } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  useEffect(() => {
    document.body.classList.add('admin-page');
    return () => {
      document.body.classList.remove('admin-page');
    };
  }, []);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'meta', 'bootstrap'))
      .then((snap) => {
        if (active && !snap.exists()) {
          setNeedsBootstrap(true);
          setUsername((prev) => prev || 'admin');
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, []);

  if (!authLoading && adminProfile) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginAdmin(username, password);
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err?.message || 'Invalid credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="admin-login-card">
      <button
        id="themeToggle"
        className="admin-theme-toggle"
        type="button"
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        title="Switch theme"
        onClick={toggleTheme}
      >
        <i
          className={isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon'}
          aria-hidden="true"
        ></i>
      </button>

      <div
        className="admin-logos"
        aria-label="Iloilo National High School and SSLG logos"
      >
        <img
          src="/assets/logos/inhs-logo.png"
          alt="Iloilo National High School logo"
        />
        <img src="/assets/logos/sslg-logo.png" alt="SSLG logo" />
      </div>

      <h1>SSLG Admin</h1>
      <p className="admin-subtitle">INHS Supreme Secondary Learner Government</p>

      {needsBootstrap && (
        <p
          style={{
            marginBottom: '18px',
            padding: '11px 13px',
            borderLeft: '4px solid #004AAD',
            borderRadius: '6px',
            background: isDark ? '#172238' : '#eff6ff',
            color: isDark ? '#bfdbfe' : '#00357A',
            fontSize: '0.82rem',
          }}
        >
          <strong>First-time setup:</strong> Sign in with a username (e.g.{' '}
          <code>admin</code>) and an 8+ character password to create the initial SSLG
          President account and seed default website records.
        </p>
      )}

      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}

      <form className="admin-form" id="adminLoginForm" onSubmit={handleSubmit}>
        <label>
          Username
          <input
            name="username"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={busy}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
          />
        </label>

        <div className="admin-login-actions">
          <button className="admin-button" type="submit" disabled={busy}>
            {busy
              ? needsBootstrap
                ? 'Initializing President account…'
                : 'Signing in…'
              : needsBootstrap
              ? 'Initialize & Sign in'
              : 'Sign in'}
          </button>
          <button
            className="admin-button admin-button-secondary"
            type="button"
            disabled={busy}
            onClick={() => navigate('/')}
          >
            Go back
          </button>
        </div>
      </form>
    </main>
  );
}
