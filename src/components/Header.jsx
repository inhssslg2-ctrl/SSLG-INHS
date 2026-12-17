import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const BANNER_MESSAGES = {
  '/': '📢 Welcome to the Official INHS SSLG Website • Stay updated with the latest announcements and events.',
  '/officers': 'Official INHS SSLG Officer Directory',
  '/announcements': 'Official INHS SSLG Announcements and Messages',
  '/resolutions': 'Official INHS SSLG Resolutions Passed',
  '/feedback':
    'Feedback is available to registered INHS students and administrators. Student accounts may send up to 5 feedback messages total.',
  '/student-dashboard': 'Student account dashboard',
};

export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { studentProfile, adminProfile, openAccessGate, logout } = useAuth();

  const [scrolled, setScrolled] = useState(false);
  const [openMenuPath, setOpenMenuPath] = useState(null);
  const [signingOut, setSigningOut] = useState(false);

  const navRef = useRef(null);
  const menuToggleRef = useRef(null);

  const menuOpen = openMenuPath === pathname;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 60);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpenMenuPath(null);
        menuToggleRef.current?.focus({ preventScroll: true });
      }
    };

    const handlePointerDown = (event) => {
      const target = event.target;
      if (
        navRef.current?.contains(target) ||
        menuToggleRef.current?.contains(target)
      ) {
        return;
      }
      setOpenMenuPath(null);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen]);

  const closeMenu = () => setOpenMenuPath(null);

  const handleStudentLogout = async () => {
    if (!window.confirm('Are you sure you want to sign out?')) return;
    setSigningOut(true);
    try {
      await logout();
      if (pathname === '/student-dashboard') {
        navigate('/');
      }
    } finally {
      setSigningOut(false);
    }
  };

  const bannerText =
    BANNER_MESSAGES[pathname] ||
    '📢 Welcome to the Official INHS SSLG Website • Stay updated with the latest announcements and events.';

  const isHome = pathname === '/';
  const isStudentDashboard = pathname === '/student-dashboard';

  return (
    <>
      <div className="announcement-bar">
        <span>{bannerText}</span>
      </div>

      <header id="header" className={scrolled ? 'scrolled' : undefined}>
        <Link to="/" className="brand" onClick={closeMenu}>
          <img
            src="/assets/logos/inhs-logo.png"
            alt="INHS Logo"
            width={48}
            height={48}
            loading="eager"
            decoding="sync"
          />
          <img
            src="/assets/logos/sslg-logo.png"
            alt="SSLG Logo"
            width={48}
            height={48}
            loading="eager"
            decoding="sync"
          />
          <div className="brand-text">
            <h1>{isHome ? 'SSLG StudentSphere' : 'INHS SSLG'}</h1>
            <span>Official Student Government</span>
          </div>
        </Link>

        <nav ref={navRef} id="navbar" className={menuOpen ? 'active' : undefined}>
          <ul onClick={closeMenu}>
            <li>
              <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : undefined)}>
                Home
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/officers"
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                Officers
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/announcements"
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                Announcements
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/resolutions"
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                Resolutions
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/feedback"
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                Feedback
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="nav-actions">
          {studentProfile ? (
            <div className="student-session">
              <Link
                className="student-session-badge"
                to="/student-dashboard"
                title="Open student dashboard"
              >
                <i className="fa-solid fa-user-check" aria-hidden="true"></i>
                <span>
                  <strong>Student</strong>
                  <small>
                    {studentProfile.full_name} · {studentProfile.student_id}
                  </small>
                </span>
              </Link>
              <button
                className="student-logout"
                type="button"
                title="Sign out student account"
                disabled={signingOut}
                onClick={handleStudentLogout}
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            !isStudentDashboard && (
              <button
                className="student-login-link"
                type="button"
                aria-label="Login as student"
                title="Student login"
                onClick={() => openAccessGate('login')}
              >
                <i className="fa-solid fa-user-graduate" aria-hidden="true"></i>
                <span>Student Login</span>
              </button>
            )
          )}

          {!isStudentDashboard && (
            <Link
              className="admin-login-link"
              to={adminProfile ? '/admin/dashboard' : '/admin/login'}
              aria-label={adminProfile ? 'Open admin dashboard' : 'Login as admin'}
              title={adminProfile ? 'Admin dashboard' : 'Admin login'}
            >
              <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
              <span>{adminProfile ? 'Admin' : 'Admin Login'}</span>
            </Link>
          )}

          <button
            id="themeToggle"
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
        </div>

        <button
          ref={menuToggleRef}
          className="menu-toggle"
          id="menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="navbar"
          onClick={() =>
            setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
          }
        >
          <i
            className={menuOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-bars'}
            aria-hidden="true"
          ></i>
        </button>
      </header>
    </>
  );
}
