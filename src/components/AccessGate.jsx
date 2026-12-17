import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PasswordInput from './PasswordInput';
import {
  SCHOOL_EMAIL_DOMAIN,
  SCHOOL_EMAIL_SUFFIX,
  normalizeSchoolEmail,
  normalizeStudentId,
  useAuth,
} from '../context/AuthContext';
import { GRADE_LEVELS, INHS_PROGRAMS } from '../data/seedData';

export default function AccessGate() {
  const {
    gateOpen,
    gateView,
    gateDismissible,
    setGateView,
    dismissGate,
    toast,
    loginStudent,
    registerStudent,
    resendStudentVerification,
    sendStudentPasswordReset,
  } = useAuth();

  const dialogRef = useRef(null);
  const guestButtonRef = useRef(null);
  const studentButtonRef = useRef(null);
  const loginStudentIdRef = useRef(null);
  const loginPasswordRef = useRef(null);
  const registerNameRef = useRef(null);
  const registerFormRef = useRef(null);
  const resetIdentifierRef = useRef(null);
  const previousActiveElementRef = useRef(null);
  const wasOpenRef = useRef(false);

  // Login form state
  const [loginStudentId, setLoginStudentId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [loginNeedsVerification, setLoginNeedsVerification] = useState(false);
  const [loginStatus, setLoginStatus] = useState({ message: '', type: '' });

  // Register form state
  const [regName, setRegName] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regEmailLocal, setRegEmailLocal] = useState('');
  const [regEmailError, setRegEmailError] = useState('');
  const [regProgram, setRegProgram] = useState('');
  const [regGradeLevel, setRegGradeLevel] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regStatus, setRegStatus] = useState({ message: '', type: '' });

  // Reset password form state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetStatus, setResetStatus] = useState({ message: '', type: '' });

  const focusViewElement = (view, hasPrefilledId = false) => {
    window.requestAnimationFrame(() => {
      if (view === 'login') {
        const target = hasPrefilledId
          ? loginPasswordRef.current
          : loginStudentIdRef.current;
        target?.focus({ preventScroll: true });
      } else if (view === 'register') {
        if (registerFormRef.current) {
          registerFormRef.current.scrollTop = 0;
        }
        registerNameRef.current?.focus({ preventScroll: true });
      } else if (view === 'reset') {
        resetIdentifierRef.current?.focus({ preventScroll: true });
      } else {
        (studentButtonRef.current || guestButtonRef.current || dialogRef.current)?.focus({
          preventScroll: true,
        });
      }
    });
  };

  const switchView = (nextView, nextLoginMessage = null, hasPrefilledId = false) => {
    setLoginStatus(nextLoginMessage || { message: '', type: '' });
    setLoginNeedsVerification(false);
    setRegStatus({ message: '', type: '' });
    setRegEmailError('');
    setResetStatus({ message: '', type: '' });
    if (nextView === 'reset' && loginStudentId.trim()) {
      setResetIdentifier(loginStudentId.trim());
    }
    setGateView(nextView);
    focusViewElement(nextView, hasPrefilledId);
  };

  // Manage initial focus on open and focus restoration on close
  useEffect(() => {
    if (gateOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previousActiveElementRef.current =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
          ? document.activeElement
          : null;

      const rafId = window.requestAnimationFrame(() => {
        if (gateView === 'login') {
          loginStudentIdRef.current?.focus({ preventScroll: true });
        } else if (gateView === 'register') {
          if (registerFormRef.current) {
            registerFormRef.current.scrollTop = 0;
          }
          registerNameRef.current?.focus({ preventScroll: true });
        } else if (gateView === 'reset') {
          resetIdentifierRef.current?.focus({ preventScroll: true });
        } else {
          (guestButtonRef.current || dialogRef.current)?.focus({
            preventScroll: true,
          });
        }
      });

      return () => window.cancelAnimationFrame(rafId);
    }

    if (!gateOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const prevEl = previousActiveElementRef.current;
      previousActiveElementRef.current = null;

      const timerId = window.setTimeout(() => {
        if (prevEl && document.contains(prevEl)) {
          prevEl.focus({ preventScroll: true });
        } else {
          document.querySelector('.hero')?.focus({ preventScroll: true });
        }
      }, 350);

      return () => window.clearTimeout(timerId);
    }

    return undefined;
  }, [gateOpen, gateView]);

  // Tab / Shift+Tab focus trap and Escape key handling while gate is open
  useEffect(() => {
    if (!gateOpen) return undefined;

    const handleKeyDown = (event) => {
      const dialogEl = dialogRef.current;
      if (!dialogEl) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        if (gateDismissible) {
          dismissGate('', '');
        } else {
          dialogEl.focus({ preventScroll: true });
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const focusableElements = [
        ...dialogEl.querySelectorAll(
          'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'
        ),
      ].filter(
        (el) => !el.disabled && !el.hidden && el.getClientRects().length > 0
      );

      if (!focusableElements.length) {
        event.preventDefault();
        dialogEl.focus({ preventScroll: true });
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeEl = document.activeElement;

      if (!dialogEl.contains(activeEl)) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
        return;
      }

      if (event.shiftKey && activeEl === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeEl === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [gateOpen, gateDismissible, dismissGate]);

  const allowedProgramType = regProgram === 'SHS' ? 'shs' : regProgram ? 'jhs' : '';

  const handleProgramChange = (value) => {
    setRegProgram(value);
    const nextType = value === 'SHS' ? 'shs' : 'jhs';
    const currentGrade = GRADE_LEVELS.find((g) => g.value === regGradeLevel);
    if (currentGrade && currentGrade.programs !== nextType) {
      setRegGradeLevel('');
    }
  };

  const handleEmailLocalChange = (rawValue) => {
    const trimmed = String(rawValue || '').replace(/\s+/g, '');
    if (!trimmed.includes('@')) {
      setRegEmailLocal(trimmed.toLowerCase());
      setRegEmailError('');
      return;
    }

    const parts = trimmed.split('@');
    const cleanLocal = parts[0].toLowerCase();
    const domainPart = parts.slice(1).join('@').toLowerCase();

    if (domainPart === SCHOOL_EMAIL_DOMAIN) {
      setRegEmailLocal(cleanLocal);
      setRegEmailError('');
      return;
    }

    if (domainPart === '' || SCHOOL_EMAIL_DOMAIN.startsWith(domainPart)) {
      setRegEmailLocal(trimmed.toLowerCase());
      setRegEmailError('');
      return;
    }

    setRegEmailLocal(cleanLocal);
    setRegEmailError(`Only ${SCHOOL_EMAIL_SUFFIX} school emails are allowed.`);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginNeedsVerification(false);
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
      if (err?.code === 'auth/email-not-verified') {
        setLoginNeedsVerification(true);
      }
      setLoginStatus({
        message: err?.message || 'Invalid Student ID/email or password.',
        type: 'error',
      });
    } finally {
      setLoginBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setResendBusy(true);
    setLoginStatus({ message: 'Sending verification email…', type: '' });

    try {
      const result = await resendStudentVerification(loginStudentId, loginPassword);
      if (result.alreadyVerified) {
        setLoginNeedsVerification(false);
        setLoginStatus({
          message:
            'Your email is already verified! Click "Continue to student access" to sign in.',
          type: 'success',
        });
      } else {
        setLoginStatus({
          message: `Verification email sent to ${result.email}! Check your inbox (and spam folder).`,
          type: 'success',
        });
      }
    } catch (err) {
      setLoginStatus({
        message: err?.message || 'Unable to resend verification email right now.',
        type: 'error',
      });
    } finally {
      setResendBusy(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();

    if (regEmailError) {
      setRegStatus({ message: regEmailError, type: 'error' });
      return;
    }

    if (!normalizeStudentId(regStudentId)) {
      setRegStatus({
        message: 'Student ID may only contain letters, numbers, and hyphens.',
        type: 'error',
      });
      return;
    }

    let fullEmail;
    try {
      fullEmail = normalizeSchoolEmail(regEmailLocal);
    } catch (err) {
      setRegStatus({
        message: err?.message || `Please enter a valid ${SCHOOL_EMAIL_SUFFIX} email.`,
        type: 'error',
      });
      return;
    }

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
      const result = await registerStudent({
        name: regName,
        studentId: regStudentId,
        email: fullEmail,
        specialProgram: regProgram,
        gradeLevel: regGradeLevel,
        password: regPassword,
      });

      // Reset register fields & switch to login prefilled with Student ID
      setRegName('');
      setRegStudentId('');
      setRegEmailLocal('');
      setRegEmailError('');
      setRegProgram('');
      setRegGradeLevel('');
      setRegPassword('');
      setRegConfirmPassword('');
      setLoginStudentId(result.studentId);
      switchView(
        'login',
        {
          message: result.verificationEmailSent
            ? `Account created! We sent a verification link to ${result.email}. Verify your email before signing in.`
            : `Account created for ${result.email}. Please use "Resend verification email" below to verify your email before signing in.`,
          type: 'success',
        },
        Boolean(result.studentId)
      );
      if (!result.verificationEmailSent) {
        setLoginNeedsVerification(true);
      }
    } catch (err) {
      setRegStatus({
        message: err?.message || 'Could not complete registration.',
        type: 'error',
      });
    } finally {
      setRegBusy(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setResetBusy(true);
    setResetStatus({ message: 'Sending password reset link…', type: '' });

    try {
      await sendStudentPasswordReset(resetIdentifier);
      setResetStatus({
        message:
          'If an account matches that Student ID or school email, a password reset link has been sent. Check your inbox and spam folder.',
        type: 'success',
      });
    } catch (err) {
      setResetStatus({
        message: err?.message || 'Unable to send password reset email right now.',
        type: 'error',
      });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <>
      <div
        className={`entry-gate-overlay${gateOpen ? '' : ' is-dismissed'}`}
        id="entryGate"
        aria-label="Website access choice"
        aria-hidden={!gateOpen}
        inert={!gateOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            if (gateDismissible) {
              dismissGate('', '');
            } else {
              dialogRef.current?.focus({ preventScroll: true });
            }
          }
        }}
      >
        <div
          ref={dialogRef}
          className={`entry-dialog${gateView === 'register' ? ' is-registering' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={
            gateView === 'login'
              ? 'loginTitle'
              : gateView === 'register'
              ? 'registerTitle'
              : gateView === 'reset'
              ? 'resetTitle'
              : 'dialogTitle'
          }
          aria-describedby={
            gateView === 'login'
              ? 'loginDescription'
              : gateView === 'register'
              ? 'registerDescription'
              : gateView === 'reset'
              ? 'resetDescription'
              : 'dialogDescription'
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
                  width={79}
                  height={79}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                />
                <span className="lockup-plus" aria-hidden="true">
                  +
                </span>
                <img
                  src="/assets/logos/sslg-logo.png"
                  alt="INHS SSLG logo"
                  width={79}
                  height={79}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                />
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
                    ref={guestButtonRef}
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
                    ref={studentButtonRef}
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
                    Student ID or School email
                    <input
                      ref={loginStudentIdRef}
                      id="studentId"
                      name="studentId"
                      type="text"
                      autoComplete="username"
                      placeholder="Enter your student ID or @iloilonhs.edu.ph email"
                      value={loginStudentId}
                      onChange={(e) => {
                        setLoginStudentId(e.target.value);
                        if (loginNeedsVerification) setLoginNeedsVerification(false);
                      }}
                      disabled={loginBusy || resendBusy}
                      required
                    />
                  </label>

                  <label htmlFor="studentPassword">
                    Password
                    <PasswordInput
                      inputRef={loginPasswordRef}
                      id="studentPassword"
                      name="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (loginNeedsVerification) setLoginNeedsVerification(false);
                      }}
                      disabled={loginBusy || resendBusy}
                      required
                    />
                  </label>

                  <div className="login-form-utility-row">
                    <button
                      type="button"
                      className="login-inline-link"
                      disabled={loginBusy || resendBusy}
                      onClick={() => switchView('reset')}
                    >
                      Forgot password?
                    </button>
                  </div>

                  <button
                    className="login-submit"
                    type="submit"
                    disabled={loginBusy || resendBusy}
                  >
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

                {loginNeedsVerification && (
                  <button
                    type="button"
                    className="resend-verification-btn"
                    disabled={loginBusy || resendBusy}
                    onClick={handleResendVerification}
                  >
                    <i className="fa-regular fa-envelope" aria-hidden="true"></i>
                    <span>
                      {resendBusy
                        ? 'Sending verification email…'
                        : 'Resend verification email'}
                    </span>
                  </button>
                )}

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
                  ref={registerFormRef}
                  className="login-form"
                  aria-busy={regBusy ? 'true' : undefined}
                  onSubmit={handleRegisterSubmit}
                >
                  <label htmlFor="registerName">
                    Full name
                    <input
                      ref={registerNameRef}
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
                    <div className="email-domain-field">
                      <input
                        id="registerEmail"
                        name="email"
                        type="text"
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        autoComplete="username"
                        placeholder="juan.delacruz"
                        aria-describedby={
                          regEmailError
                            ? 'registerEmailSuffix registerEmailError'
                            : 'registerEmailSuffix'
                        }
                        aria-invalid={regEmailError ? 'true' : undefined}
                        value={regEmailLocal}
                        onChange={(e) => handleEmailLocalChange(e.target.value)}
                        disabled={regBusy}
                        required
                      />
                      <span
                        id="registerEmailSuffix"
                        className="email-domain-suffix"
                      >
                        {SCHOOL_EMAIL_SUFFIX}
                      </span>
                    </div>
                    {regEmailError && (
                      <span
                        id="registerEmailError"
                        className="field-inline-error"
                        role="alert"
                      >
                        {regEmailError}
                      </span>
                    )}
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
                    <PasswordInput
                      id="registerPassword"
                      name="password"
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
                    <PasswordInput
                      id="registerConfirmPassword"
                      name="confirmPassword"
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
                  onClick={() => switchView('login')}
                >
                  <i className="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
                  <span>Already registered? Login instead</span>
                </button>
              </div>
            )}

            {gateView === 'reset' && (
              <div className="reset-view">
                <button
                  className="login-back"
                  type="button"
                  onClick={() => switchView('login')}
                >
                  <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                  <span>Back to student login</span>
                </button>

                <h2 id="resetTitle">Reset password</h2>
                <p id="resetDescription">
                  Enter your Student ID or INHS school email and we’ll send a reset link.
                </p>

                <form
                  className="login-form"
                  aria-busy={resetBusy ? 'true' : undefined}
                  onSubmit={handleResetSubmit}
                >
                  <label htmlFor="resetIdentifier">
                    Student ID or School email
                    <input
                      ref={resetIdentifierRef}
                      id="resetIdentifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      placeholder="Student ID or you@iloilonhs.edu.ph"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      disabled={resetBusy}
                      required
                    />
                  </label>

                  <button className="login-submit" type="submit" disabled={resetBusy}>
                    {resetBusy ? 'Sending reset link…' : 'Send reset link'}
                  </button>
                </form>

                <p
                  className={`login-status${
                    resetStatus.type ? ` is-${resetStatus.type}` : ''
                  }`}
                  aria-live="polite"
                >
                  {resetStatus.message}
                </p>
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
