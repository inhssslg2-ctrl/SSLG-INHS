import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const BANNER_MESSAGES = {
  '/': 'Official INHS SSLG Portal — Stay updated with campus announcements & events.',
  '/officers': 'Official INHS SSLG Officer Directory',
  '/announcements': 'Official INHS SSLG Announcements and Advisories',
  '/resolutions': 'Official INHS SSLG Resolutions Passed',
  '/feedback':
    'Student feedback portal — Registered learners may submit up to 5 concerns.',
  '/student-dashboard': 'Student account dashboard & profile security',
};

const MOBILE_BANNER_MESSAGES = {
  '/': 'INHS SSLG Official Portal',
  '/officers': 'SSLG Officer Directory',
  '/announcements': 'INHS SSLG Announcements',
  '/resolutions': 'Official SSLG Resolutions',
  '/feedback': 'Student Feedback Portal',
  '/student-dashboard': 'Student Dashboard',
};

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: 'fa-solid fa-house', end: true },
  { to: '/officers', label: 'Officers', icon: 'fa-solid fa-users' },
  { to: '/announcements', label: 'Announcements', icon: 'fa-solid fa-bullhorn' },
  { to: '/resolutions', label: 'Resolutions', icon: 'fa-solid fa-file-signature' },
  { to: '/feedback', label: 'Feedback', icon: 'fa-solid fa-comment-dots' },
];

function getStudentInitials(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getShortName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'Student';
  if (parts.length <= 2) return parts.join(' ');
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { studentProfile, adminProfile, openAccessGate, logout } = useAuth();

  const [scrolled, setScrolled] = useState(false);
  const [openMenuPath, setOpenMenuPath] = useState(null);
  const [openAccountPath, setOpenAccountPath] = useState(null);
  const [signingOut, setSigningOut] = useState(false);

  const drawerRef = useRef(null);
  const menuToggleRef = useRef(null);
  const accountMenuRef = useRef(null);
  const accountTriggerRef = useRef(null);

  const menuOpen = openMenuPath === pathname;
  const accountOpen = openAccountPath === pathname;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 60);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen && !accountOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (accountOpen) {
        setOpenAccountPath(null);
        accountTriggerRef.current?.focus({ preventScroll: true });
      }
      if (menuOpen) {
        setOpenMenuPath(null);
        menuToggleRef.current?.focus({ preventScroll: true });
      }
    };

    const handlePointerDown = (event) => {
      const target = event.target;
      if (
        menuOpen &&
        !drawerRef.current?.contains(target) &&
        !menuToggleRef.current?.contains(target)
      ) {
        setOpenMenuPath(null);
      }
      if (accountOpen && !accountMenuRef.current?.contains(target)) {
        setOpenAccountPath(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen, accountOpen]);

  useEffect(() => {
    document.body.classList.toggle('nav-drawer-open', menuOpen);
    return () => {
      document.body.classList.remove('nav-drawer-open');
    };
  }, [menuOpen]);

  const closeMenu = () => setOpenMenuPath(null);
  const closeAccountMenu = () => setOpenAccountPath(null);

  const handleStudentLogout = async () => {
    if (!window.confirm('Are you sure you want to sign out?')) return;
    setSigningOut(true);
    closeMenu();
    closeAccountMenu();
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
    'Official INHS SSLG Portal — Stay updated with campus announcements & events.';
  const mobileBannerText =
    MOBILE_BANNER_MESSAGES[pathname] || 'INHS SSLG Official Portal';

  const isStudentDashboard = pathname === '/student-dashboard';

  return (
    <>
      <div className="announcement-bar">
        <div className="announcement-inner">
          <span className="announcement-pill">SY 2026–2027</span>
          <span className="announcement-text announcement-text-desktop">
            {bannerText}
          </span>
          <span className="announcement-text announcement-text-mobile">
            {mobileBannerText}
          </span>
          {pathname !== '/announcements' && (
            <Link to="/announcements" className="announcement-link">
              <span>Updates</span>
              <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>
          )}
        </div>
      </div>

      <header id="header" className={scrolled ? 'scrolled' : undefined}>
        <Link to="/" className="brand" onClick={closeMenu}>
          <img
            src="/assets/logos/inhs-logo.png"
            alt="INHS Logo"
            width={44}
            height={44}
            loading="eager"
            decoding="sync"
          />
          <img
            src="/assets/logos/sslg-logo.png"
            alt="SSLG Logo"
            width={44}
            height={44}
            loading="eager"
            decoding="sync"
          />
          <div className="brand-text">
            <h1>SSLG StudentSphere</h1>
            <span>Official Student Government</span>
          </div>
        </Link>

        <nav id="navbar" aria-label="Primary navigation">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'active' : undefined)}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="nav-actions">
          {studentProfile ? (
            <div className="account-menu" ref={accountMenuRef}>
              <button
                ref={accountTriggerRef}
                type="button"
                className="account-trigger"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-label="Open student account menu"
                onClick={() =>
                  setOpenAccountPath((prev) => (prev === pathname ? null : pathname))
                }
              >
                <span className="account-avatar" aria-hidden="true">
                  {getStudentInitials(studentProfile.full_name)}
                </span>
                <span className="account-name">
                  {getShortName(studentProfile.full_name)}
                </span>
                <i
                  className={`fa-solid fa-chevron-down account-chevron${
                    accountOpen ? ' is-open' : ''
                  }`}
                  aria-hidden="true"
                ></i>
              </button>

              {accountOpen && (
                <div className="account-dropdown" role="menu">
                  <div className="account-dropdown-header">
                    <strong>{studentProfile.full_name}</strong>
                    <span>
                      {studentProfile.student_id}
                      {studentProfile.grade_level
                        ? ` · ${studentProfile.grade_level}`
                        : ''}
                    </span>
                  </div>

                  <Link
                    to="/student-dashboard"
                    className="account-dropdown-item"
                    role="menuitem"
                    onClick={closeAccountMenu}
                  >
                    <i className="fa-solid fa-id-card" aria-hidden="true"></i>
                    <span>Student Dashboard</span>
                  </Link>

                  <Link
                    to="/feedback"
                    className="account-dropdown-item"
                    role="menuitem"
                    onClick={closeAccountMenu}
                  >
                    <i className="fa-solid fa-comment-dots" aria-hidden="true"></i>
                    <span>Submit Feedback</span>
                  </Link>

                  <div className="account-dropdown-divider" role="separator"></div>

                  <button
                    type="button"
                    className="account-dropdown-item is-danger"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleStudentLogout}
                  >
                    <i
                      className="fa-solid fa-right-from-bracket"
                      aria-hidden="true"
                    ></i>
                    <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : adminProfile ? (
            !isStudentDashboard && (
              <Link
                className="nav-pill-primary"
                to="/admin/dashboard"
                aria-label="Open admin dashboard"
                title="Admin dashboard"
              >
                <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
                <span>Admin Panel</span>
              </Link>
            )
          ) : (
            !isStudentDashboard && (
              <>
                <button
                  className="nav-pill-primary"
                  type="button"
                  aria-label="Login as student"
                  title="Student login"
                  onClick={() => openAccessGate('login')}
                >
                  <i className="fa-solid fa-user-graduate" aria-hidden="true"></i>
                  <span>Student Login</span>
                </button>

                <Link
                  className="nav-pill-secondary"
                  to="/admin/login"
                  aria-label="Login as admin"
                  title="Admin login"
                >
                  <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
                  <span>Admin</span>
                </Link>
              </>
            )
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

          <button
            ref={menuToggleRef}
            className="menu-toggle"
            id="menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobileDrawer"
            onClick={() =>
              setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
            }
          >
            <i
              className={menuOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-bars'}
              aria-hidden="true"
            ></i>
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          className={`nav-backdrop${scrolled ? ' is-scrolled' : ''}`}
          aria-hidden="true"
          onClick={closeMenu}
        ></div>
      )}

      <aside
        ref={drawerRef}
        id="mobileDrawer"
        className={`mobile-drawer${menuOpen ? ' active' : ''}${
          scrolled ? ' is-scrolled' : ''
        }`}
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <nav className="mobile-drawer-nav" aria-label="Mobile links">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'active' : undefined)}
                  onClick={closeMenu}
                >
                  <i className={item.icon} aria-hidden="true"></i>
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mobile-drawer-account">
          {studentProfile ? (
            <>
              <div className="mobile-drawer-profile">
                <span className="account-avatar" aria-hidden="true">
                  {getStudentInitials(studentProfile.full_name)}
                </span>
                <div className="mobile-drawer-profile-copy">
                  <strong>{studentProfile.full_name}</strong>
                  <span>
                    {studentProfile.student_id}
                    {studentProfile.grade_level
                      ? ` · ${studentProfile.grade_level}`
                      : ''}
                  </span>
                </div>
              </div>

              <Link
                to="/student-dashboard"
                className="mobile-drawer-btn-secondary"
                onClick={closeMenu}
              >
                <i className="fa-solid fa-id-card" aria-hidden="true"></i>
                <span>Student Dashboard</span>
              </Link>

              <button
                type="button"
                className="mobile-drawer-btn-danger"
                disabled={signingOut}
                onClick={handleStudentLogout}
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </>
          ) : adminProfile ? (
            <Link
              to="/admin/dashboard"
              className="mobile-drawer-btn-primary"
              onClick={closeMenu}
            >
              <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
              <span>Admin Panel</span>
            </Link>
          ) : (
            <>
              <button
                type="button"
                className="mobile-drawer-btn-primary"
                onClick={() => {
                  closeMenu();
                  openAccessGate('login');
                }}
              >
                <i className="fa-solid fa-user-graduate" aria-hidden="true"></i>
                <span>Student Login</span>
              </button>

              <Link
                to="/admin/login"
                className="mobile-drawer-btn-secondary"
                onClick={closeMenu}
              >
                <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
                <span>Admin Login</span>
              </Link>
            </>
          )}
        </div>

        <p className="mobile-drawer-foot">INHS SSLG · SY 2026–2027</p>
      </aside>
    </>
  );
}
