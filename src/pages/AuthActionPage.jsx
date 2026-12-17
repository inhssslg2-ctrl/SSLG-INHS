import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { auth } from '../firebase';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import PasswordInput from '../components/PasswordInput';

// Deduplicate one-time action code execution across React StrictMode double mounts.
const actionPromiseCache = new Map();

function runActionOnce(key, task) {
  if (!actionPromiseCache.has(key)) {
    actionPromiseCache.set(key, Promise.resolve().then(task));
  }
  return actionPromiseCache.get(key);
}

function mapActionError(err, mode) {
  switch (err?.code) {
    case 'auth/expired-action-code':
      return mode === 'resetPassword'
        ? 'This password reset link has expired. Please request a new reset link from Student Login.'
        : 'This verification link has expired. Open Student Login and click "Resend verification email" for a fresh link.';
    case 'auth/invalid-action-code':
      return mode === 'resetPassword'
        ? 'This password reset link is invalid or has already been used. Request a new reset link if needed.'
        : 'This verification link is invalid or has already been used. Try signing in or request a new verification email.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact the INHS SSLG.';
    case 'auth/user-not-found':
      return 'No account matches this action link.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters long.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      return err?.message || 'Unable to complete this account action.';
  }
}

export default function AuthActionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const { openAccessGate } = useAuth();

  const mode = searchParams.get('mode') || '';
  const oobCode = searchParams.get('oobCode') || '';
  const actionKey = `${mode}:${oobCode}`;
  const isValidParams = Boolean(
    oobCode && ['verifyEmail', 'resetPassword', 'recoverEmail'].includes(mode)
  );

  // Store async outcome keyed by actionKey so URL changes never show stale state
  // and effects never call setState synchronously.
  const [actionOutcome, setActionOutcome] = useState(null);

  // Password reset form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.body.classList.add('admin-page');
    return () => {
      document.body.classList.remove('admin-page');
    };
  }, []);

  useEffect(() => {
    if (!isValidParams) {
      return undefined;
    }

    let active = true;

    if (mode === 'verifyEmail') {
      runActionOnce(actionKey, () => applyActionCode(auth, oobCode))
        .then(() => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'success',
            title: 'Email verified!',
            message:
              'Your INHS StudentSphere account is verified. You can now sign in with your Student ID or school email.',
            targetEmail: '',
          });
        })
        .catch((err) => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'error',
            title: 'Verification failed',
            message: mapActionError(err, mode),
            targetEmail: '',
          });
        });
    } else if (mode === 'resetPassword') {
      runActionOnce(actionKey, () => verifyPasswordResetCode(auth, oobCode))
        .then((email) => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'reset-form',
            title: 'Choose a new password',
            message: email
              ? `Create a new password for ${email}.`
              : 'Enter a new password for your INHS student account.',
            targetEmail: email || '',
          });
        })
        .catch((err) => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'error',
            title: 'Reset link unavailable',
            message: mapActionError(err, mode),
            targetEmail: '',
          });
        });
    } else if (mode === 'recoverEmail') {
      runActionOnce(actionKey, async () => {
        const info = await checkActionCode(auth, oobCode);
        await applyActionCode(auth, oobCode);
        return info?.data?.email || '';
      })
        .then((restoredEmail) => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'success',
            title: 'Email address restored',
            message: restoredEmail
              ? `Your account email (${restoredEmail}) has been restored. We recommend resetting your password right away.`
              : 'Your previous account email address has been restored.',
            targetEmail: restoredEmail || '',
          });
        })
        .catch((err) => {
          if (!active) return;
          setActionOutcome({
            key: actionKey,
            status: 'error',
            title: 'Recovery failed',
            message: mapActionError(err, mode),
            targetEmail: '',
          });
        });
    }

    return () => {
      active = false;
    };
  }, [actionKey, isValidParams, mode, oobCode]);

  const currentOutcome =
    actionOutcome && actionOutcome.key === actionKey ? actionOutcome : null;

  let status;
  let title;
  let message;
  let targetEmail = '';

  if (!isValidParams) {
    status = 'error';
    title = 'Invalid or incomplete link';
    message =
      'This account action link is missing required details. Return to the website and request a new verification or password reset email.';
  } else if (currentOutcome) {
    ({ status, title, message, targetEmail } = currentOutcome);
  } else {
    status = 'loading';
    title =
      mode === 'verifyEmail'
        ? 'Verifying school email…'
        : mode === 'resetPassword'
        ? 'Checking reset link…'
        : 'Restoring account email…';
    message =
      mode === 'verifyEmail'
        ? 'Confirming your @iloilonhs.edu.ph email address.'
        : mode === 'resetPassword'
        ? 'Validating your password reset request.'
        : 'Checking your email recovery request.';
  }

  const handleGoToStudentLogin = () => {
    navigate('/');
    openAccessGate('login', { dismissible: true });
  };

  const handleReturnHome = () => {
    navigate('/');
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (newPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords must match.');
      return;
    }

    setBusy(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setActionOutcome({
        key: actionKey,
        status: 'success',
        title: 'Password updated!',
        message: targetEmail
          ? `Your password for ${targetEmail} has been updated. You can now sign in with your new password.`
          : 'Your password has been updated. You can now sign in with your new password.',
        targetEmail,
      });
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setFormError(mapActionError(err, 'resetPassword'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="admin-login-card auth-action-card">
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

      <div className={`auth-action-icon is-${status}`} aria-hidden="true">
        {status === 'loading' && <i className="fa-solid fa-spinner fa-spin"></i>}
        {status === 'success' && <i className="fa-solid fa-circle-check"></i>}
        {status === 'error' && <i className="fa-solid fa-circle-exclamation"></i>}
        {status === 'reset-form' && <i className="fa-solid fa-key"></i>}
      </div>

      <h1>{title}</h1>
      <p className="admin-subtitle">{message}</p>

      {status === 'loading' && (
        <div className="auth-action-status-box is-loading" role="status" aria-live="polite">
          Processing request with Firebase Authentication…
        </div>
      )}

      {status === 'error' && (
        <div className="auth-action-status-box is-error" role="alert">
          Need a fresh link? Open Student Login and click{' '}
          <strong>Resend verification email</strong> or{' '}
          <strong>Forgot password?</strong>.
        </div>
      )}

      {status === 'reset-form' && (
        <form className="admin-form" onSubmit={handleResetSubmit}>
          {formError && (
            <p className="admin-error" role="alert">
              {formError}
            </p>
          )}

          <label htmlFor="actionNewPassword">
            New password
            <PasswordInput
              id="actionNewPassword"
              name="newPassword"
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={busy}
              required
            />
          </label>

          <label htmlFor="actionConfirmPassword">
            Confirm new password
            <PasswordInput
              id="actionConfirmPassword"
              name="confirmPassword"
              minLength={8}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={busy}
              required
            />
          </label>

          <div className="admin-login-actions">
            <button className="admin-button" type="submit" disabled={busy}>
              {busy ? 'Updating password…' : 'Update password'}
            </button>
            <button
              className="admin-button admin-button-secondary"
              type="button"
              disabled={busy}
              onClick={handleReturnHome}
            >
              Return to Home
            </button>
          </div>
        </form>
      )}

      {(status === 'success' || status === 'error') && (
        <div className="admin-login-actions">
          <button
            className="admin-button"
            type="button"
            onClick={handleGoToStudentLogin}
          >
            Go to Student Login
          </button>
          <button
            className="admin-button admin-button-secondary"
            type="button"
            onClick={handleReturnHome}
          >
            Return to Home
          </button>
        </div>
      )}
    </main>
  );
}
