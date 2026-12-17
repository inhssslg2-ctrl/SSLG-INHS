import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PasswordInput from '../components/PasswordInput';

export default function StudentDashboardPage() {
  const { studentProfile, adminProfile, authLoading, changeStudentPassword } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ message: '', isError: false });

  if (authLoading) {
    return (
      <main className="student-dashboard-page">
        <div className="student-dashboard">
          <section className="dashboard-heading">
            <p className="section-kicker">Student area</p>
            <h2>Loading your dashboard…</h2>
          </section>
        </div>
      </main>
    );
  }

  if (!studentProfile || adminProfile) {
    return <Navigate to="/" replace />;
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setStatus({ message: '', isError: false });

    if (newPassword.length < 8) {
      setStatus({
        message: 'New password must be at least 8 characters.',
        isError: true,
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatus({ message: 'Passwords must match.', isError: true });
      return;
    }

    if (newPassword === currentPassword) {
      setStatus({
        message: 'New password must be different from your current password.',
        isError: true,
      });
      return;
    }

    setBusy(true);
    try {
      await changeStudentPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus({
        message: 'Your password was changed successfully.',
        isError: false,
      });
    } catch (err) {
      setStatus({
        message: err?.message || 'Unable to change password.',
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="student-dashboard-page">
      <div className="student-dashboard">
        <section className="dashboard-heading">
        <p className="section-kicker">Student area</p>
        <h2>
          Welcome, <span>{studentProfile.full_name}</span>.
        </h2>
        <p>Review your registered information and keep your account secure.</p>
      </section>

      <section className="profile-panel" aria-labelledby="profileTitle">
        <div className="panel-heading">
          <div>
            <p className="section-kicker">Account profile</p>
            <h3 id="profileTitle">Your information</h3>
          </div>
          <i className="fa-solid fa-id-card" aria-hidden="true"></i>
        </div>

        <div className="profile-grid">
          <div className="profile-item">
            <span>Student number</span>
            <strong>{studentProfile.student_id || '-'}</strong>
          </div>
          <div className="profile-item">
            <span>School email</span>
            <strong>{studentProfile.email || '-'}</strong>
          </div>
          <div className="profile-item">
            <span>Grade level</span>
            <strong>{studentProfile.grade_level || 'Not provided'}</strong>
          </div>
          <div className="profile-item">
            <span>Special program</span>
            <strong>{studentProfile.special_program || 'Not provided'}</strong>
          </div>
        </div>
      </section>

      <section className="security-panel" aria-labelledby="securityTitle">
        <div className="panel-heading">
          <div>
            <p className="section-kicker">Account security</p>
            <h3 id="securityTitle">Change password</h3>
          </div>
          <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
        </div>

        <p className="security-copy">
          Confirm your current password before choosing a new password.
        </p>

        <form className="password-form" onSubmit={handlePasswordSubmit}>
          <label htmlFor="passwordEmail">
            School email
            <input
              id="passwordEmail"
              name="email"
              type="email"
              value={studentProfile.email || ''}
              readOnly
            />
          </label>

          <label htmlFor="currentPassword">
            Current password
            <PasswordInput
              id="currentPassword"
              name="currentPassword"
              autoComplete="current-password"
              placeholder="Enter your current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={busy}
              required
            />
          </label>

          <div className="password-new">
            <label htmlFor="newPassword">
              New password
              <PasswordInput
                id="newPassword"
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

            <label htmlFor="confirmNewPassword">
              Confirm new password
              <PasswordInput
                id="confirmNewPassword"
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

            <button className="dashboard-button" type="submit" disabled={busy}>
              <i
                className={
                  busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-key'
                }
                aria-hidden="true"
              ></i>
              <span>{busy ? 'Updating password...' : 'Change password'}</span>
            </button>
          </div>

          <p
            className={`form-status${status.isError ? ' is-error' : ''}`}
            role="status"
            aria-live="polite"
          >
            {status.message}
          </p>
        </form>
      </section>
      </div>
    </main>
  );
}
