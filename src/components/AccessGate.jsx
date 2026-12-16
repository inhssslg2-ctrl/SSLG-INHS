import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GRADE_LEVELS, INHS_PROGRAMS } from '../data/seedData';

export default function AccessGate() {
  const {
    gateOpen,
    gateView,
    setGateView,
    dismissGate,
    toast,
    loginStudent,
    registerStudent,
  } = useAuth();

  // Login form state
  const [loginStudentId, setLoginStudentId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginStatus, setLoginStatus] = useState({ message: '', type: '' });

  // Register form state
  const [regName, setRegName] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regProgram, setRegProgram] = useState('');
  const [regGradeLevel, setRegGradeLevel] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regStatus, setRegStatus] = useState({ message: '', type: '' });

  const switchView = (nextView, nextLoginMessage = null) => {
    setLoginStatus(nextLoginMessage || { message: '', type: '' });
    setRegStatus({ message: '', type: '' });
    setGateView(nextView);
  };

  const allowedProgramType = regProgram === 'SHS' ? 'shs' : regProgram ? 'jhs' : '';

  const handleProgramChange = (value) => {
    setRegProgram(value);
    const nextType = value === 'SHS' ? 'shs' : 'jhs';
    const currentGrade = GRADE_LEVELS.find((g) => g.value === regGradeLevel);
    if (currentGrade && currentGrade.programs !== nextType) {
      setRegGradeLevel('');
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginStatus({ message: 'Signing you in…', type: '' });

    try {
      const student = await loginStudent(loginStudentId, loginPassword);
      setLoginStatus({ message: 'Student login successful.', type: 'success' });
      setLoginPassword('');
      dismissGate(
        'Student login successful.',
        `Welcome back, ${student.full_name || 'student'}!`
      );
    } catch (err) {
      setLoginStatus({
        message: err?.message || 'Invalid Student ID or password.',
        type: 'error',
      });
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (regPassword.length < 8) {
      setRegStatus({
        message: 'Password must be at least 8 characters.',
        type: 'error',
      });
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegStatus({ message: 'Passwords must match.', type: 'error' });
      return;
    }

    setRegBusy(true);
    setRegStatus({ message: 'Creating your student account…', type: '' });

    try {
      const createdId = regStudentId.trim();
      await registerStudent({
        name: regName,
        studentId: createdId,
        email: regEmail,
        specialProgram: regProgram,
        gradeLevel: regGradeLevel,
        password: regPassword,
      });

      // Reset register fields & switch to login prefilled with Student ID
      setRegName('');
      setRegStudentId('');
      setRegEmail('');
      setRegProgram('');
      setRegGradeLevel('');
      setRegPassword('');
      setRegConfirmPassword('');
      setLoginStudentId(createdId);
      switchView('login', {
        message: 'Registration successful. You can now sign in.',
        type: 'success',
      });
    } catch (err) {
      setRegStatus({
        message: err?.message || 'Could not complete registration.',
        type: 'error',
      });
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <>
      <div
        className={`entry-gate-overlay${gateOpen ? '' : ' is-dismissed'}`}
        id="entryGate"
        aria-label="Website access choice"
        aria-hidden={!gateOpen}
      >
        <div
          className={`entry-dialog${gateView === 'register' ? ' is-registering' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={
            gateView === 'login'
              ? 'loginTitle'
              : gateView === 'register'
              ? 'registerTitle'
              : 'dialogTitle'
          }
          tabIndex={-1}
        >
          <div className="brand-panel">
            <div>
              <p className="panel-kicker">INHS / SSLG · 2026</p>

              <div className="dual-lockup" aria-label="INHS and SSLG identity">
                <img
                  src="/assets/logos/inhs-logo.png"
                  alt="Iloilo National High School seal"
                />
                <span className="lockup-plus" aria-hidden="true">
                  +
                </span>
                <img src="/assets/logos/sslg-logo.png" alt="INHS SSLG logo" />
              </div>

              <h2>
                Lead with purpose.
                <br />
                Serve with pride.
              </h2>

              <p className="mission">
                A shared space for the INHS community to stay informed, connected, and
                empowered.
              </p>
            </div>

            <p className="panel-foot">
              <i className="fa-solid fa-shield-heart" aria-hidden="true"></i>
              <span>Your access helps us tailor the experience to every learner.</span>
            </p>
          </div>

          <div className="choice-panel">
            {gateView === 'welcome' && (
              <div className="welcome-view">
                <p className="choice-kicker">Welcome to INHS SSLG</p>

                <div className="choice-heading">
                  <h1 id="dialogTitle">
                    Welcome to
                    <br />
                    <span>SSLG StudentSphere</span>
                  </h1>

                  <p id="dialogDescription">
                    Choose how you’d like to continue. You can explore public updates or
                    access student-only tools.
                  </p>
                </div>

                <div className="choice-stack" aria-label="Access options">
                  <button
                    className="choice-card guest"
                    type="button"
                    onClick={() => dismissGate()}
                  >
                    <span className="choice-icon" aria-hidden="true">
                      <i className="fa-solid fa-users"></i>
                    </span>
                    <span className="choice-copy">
                      <strong>Continue as Guest</strong>
                      <span>Browse announcements, projects, and school updates.</span>
                    </span>
                    <span className="choice-arrow" aria-hidden="true">
                      <i className="fa-solid fa-arrow-right"></i>
                    </span>
                  </button>

                  <button
                    className="choice-card student"
                    type="button"
                    onClick={() => switchView('login')}
                  >
                    <span className="choice-icon" aria-hidden="true">
                      <i className="fa-solid fa-id-card"></i>
                    </span>
                    <span className="choice-copy">
                      <strong>Login as Student</strong>
                      <span>Use your student account for personalized access.</span>
                    </span>
                    <span className="choice-arrow" aria-hidden="true">
                      <i className="fa-solid fa-arrow-right"></i>
                    </span>
                  </button>

                  <Link
                    className="choice-card admin"
                    to="/admin/login"
                    onClick={() => dismissGate('', '')}
                  >
                    <span className="choice-icon" aria-hidden="true">
                      <i className="fa-solid fa-user-shield"></i>
                    </span>
                    <span className="choice-copy">
                      <strong>Login as Admin</strong>
                      <span>Manage announcements, events, and learner profiles.</span>
                    </span>
                    <span className="choice-arrow" aria-hidden="true">
                      <i className="fa-solid fa-arrow-right"></i>
                    </span>
                  </Link>
                </div>

                <button
                  className="register-link"
                  type="button"
                  onClick={() => switchView('register')}
                >
                  <i className="fa-solid fa-user-plus" aria-hidden="true"></i>
                  <span>New student? Register here</span>
                </button>
              </div>
            )}

            {gateView === 'login' && (
              <div className="login-view">
                <button
                  className="login-back"
                  type="button"
                  onClick={() => switchView('welcome')}
                >
                  <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                  <span>Back to access choices</span>
                </button>

                <h2 id="loginTitle">Student login</h2>
                <p id="loginDescription">Sign in with your INHS student account.</p>

                <form
                  className="login-form"
                  aria-busy={loginBusy ? 'true' : undefined}
                  onSubmit={handleLoginSubmit}
                >
                  <label htmlFor="studentId">
                    Student ID
                    <input
                      id="studentId"
                      name="studentId"
                      type="text"
                      autoComplete="username"
                      placeholder="Enter your student ID"
                      value={loginStudentId}
                      onChange={(e) => setLoginStudentId(e.target.value)}
                      disabled={loginBusy}
                      required
                    />
                  </label>

                  <label htmlFor="studentPassword">
                    Password
                    <input
                      id="studentPassword"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      disabled={loginBusy}
                      required
                    />
                  </label>

                  <button className="login-submit" type="submit" disabled={loginBusy}>
                    {loginBusy ? 'Signing you in…' : 'Continue to student access'}
                  </button>
                </form>

                <p
                  className={`login-status${
                    loginStatus.type ? ` is-${loginStatus.type}` : ''
                  }`}
                  aria-live="polite"
                >
                  {loginStatus.message}
                </p>

                <button
                  className="form-switch"
                  type="button"
                  onClick={() => switchView('register')}
                >
                  <i className="fa-solid fa-user-plus" aria-hidden="true"></i>
                  <span>Need an account? Register as a student</span>
                </button>
              </div>
            )}

            {gateView === 'register' && (
              <div className="register-view">
                <button
                  className="login-back"
                  type="button"
                  onClick={() => switchView('welcome')}
                >
                  <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                  <span>Back to access choices</span>
                </button>

                <h2 id="registerTitle">Create student account</h2>
                <p id="registerDescription">
                  Register once to unlock student-only tools and updates.
                </p>

                <form
                  className="login-form"
                  aria-busy={regBusy ? 'true' : undefined}
                  onSubmit={handleRegisterSubmit}
                >
                  <label htmlFor="registerName">
                    Full name
                    <input
                      id="registerName"
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder="Enter your full name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      disabled={regBusy}
                      required
                    />
                  </label>

                  <label htmlFor="registerStudentId">
                    Student ID
                    <input
                      id="registerStudentId"
                      name="studentId"
                      type="text"
                      autoComplete="username"
                      placeholder="Enter your student ID"
                      value={regStudentId}
                      onChange={(e) => setRegStudentId(e.target.value)}
                      disabled={regBusy}
                      required
                    />
                  </label>

                  <label htmlFor="registerEmail">
                    School email
                    <input
                      id="registerEmail"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@iloilonhs.edu.ph"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      disabled={regBusy}
                      required
                    />
                  </label>

                  <label htmlFor="registerProgram">
                    INHS Program
                    <select
                      id="registerProgram"
                      name="specialProgram"
                      value={regProgram}
                      onChange={(e) => handleProgramChange(e.target.value)}
                      disabled={regBusy}
                      required
                    >
                      <option value="">Select a program</option>
                      {INHS_PROGRAMS.map((prog) => (
                        <option key={prog} value={prog}>
                          {prog}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label htmlFor="registerGradeLevel">
                    Grade level
                    <select
                      id="registerGradeLevel"
                      name="gradeLevel"
                      value={regGradeLevel}
                      onChange={(e) => setRegGradeLevel(e.target.value)}
                      disabled={regBusy}
                      required
                    >
                      <option value="">Select a grade level</option>
                      {GRADE_LEVELS.map((grade) => (
                        <option
                          key={grade.value}
                          value={grade.value}
                          disabled={
                            Boolean(allowedProgramType) &&
                            grade.programs !== allowedProgramType
                          }
                        >
                          {grade.value}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label htmlFor="registerPassword">
                    Create password
                    <input
                      id="registerPassword"
                      name="password"
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      disabled={regBusy}
                      required
                    />
                  </label>

                  <label htmlFor="registerConfirmPassword">
                    Confirm password
                    <input
                      id="registerConfirmPassword"
                      name="confirmPassword"
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      disabled={regBusy}
                      required
                    />
                  </label>

                  <button className="login-submit" type="submit" disabled={regBusy}>
                    {regBusy ? 'Creating account…' : 'Create account'}
                  </button>
                </form>

                <p
                  className={`login-status${
                    regStatus.type ? ` is-${regStatus.type}` : ''
                  }`}
                  aria-live="polite"
                >
                  {regStatus.message}
                </p>

                <button
                  className="form-switch"
                  type="button"
                  onClick={() => setGateView('login')}
                >
                  <i className="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
                  <span>Already registered? Login instead</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className={`guest-toast${toast.visible ? ' is-visible' : ''}`}
        id="guestToast"
        role="status"
        aria-live="polite"
        aria-hidden={!toast.visible}
      >
        <i className="fa-solid fa-check" aria-hidden="true"></i>
        <span>
          <strong>{toast.title || 'Guest access enabled'}</strong>
          <span>
            {toast.message || 'You’re browsing the public INHS SSLG website.'}
          </span>
        </span>
      </div>
    </>
  );
}
