import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DEVELOPERS = [
  {
    name: 'Edrome Charles Otocan',
    url: 'https://www.facebook.com/share/1DaUX4ZrX3/',
  },
  {
    name: 'Andrei Emanuelle Jalbuena',
    url: 'https://www.facebook.com/share/1KDmtjhWyM/',
  },
  {
    name: 'John Cedric Aristoki',
    url: 'https://www.facebook.com/share/17p2bDWAKZ/',
  },
  {
    name: 'Kristoff Ryx Oton',
    url: 'https://www.facebook.com/share/18xpDPXwkV/',
  },
];

export default function Footer() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { studentProfile, adminProfile, openAccessGate } = useAuth();

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContactClick = (e) => {
    e.preventDefault();
    if (pathname !== '/') {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-grid">
          {/* Column 1: Brand & Social */}
          <div className="footer-brand">
            <div className="footer-brand-lockup">
              <div className="footer-logos" aria-label="INHS and SSLG logos">
                <span className="footer-logo-badge">
                  <img
                    src="/assets/logos/inhs-logo.png"
                    alt="Iloilo National High School seal"
                    width={40}
                    height={40}
                  />
                </span>
                <span className="footer-logo-badge">
                  <img
                    src="/assets/logos/sslg-logo.png"
                    alt="INHS SSLG logo"
                    width={40}
                    height={40}
                  />
                </span>
              </div>

              <div className="footer-brand-title">
                <h3>SSLG StudentSphere</h3>
                <span>INHS Official Student Government</span>
              </div>
            </div>

            <p className="footer-tagline">
              Leading with Integrity, Serving with Excellence, and Empowering Every
              Iloilo National High School Learner.
            </p>

            <div className="footer-socials" aria-label="INHS SSLG quick links">
              <a
                href="https://www.facebook.com/share/1BmS4zWeZz/"
                target="_blank"
                rel="noreferrer"
                aria-label="INHS SSLG Facebook Page"
                title="Facebook Page"
              >
                <i className="fa-brands fa-facebook-f" aria-hidden="true"></i>
              </a>
              <a
                href="mailto:sslg@iloilonhs.edu.ph"
                aria-label="Email INHS SSLG"
                title="sslg@iloilonhs.edu.ph"
              >
                <i className="fa-solid fa-envelope" aria-hidden="true"></i>
              </a>
              <a
                href="#contact"
                onClick={handleContactClick}
                aria-label="INHS Campus Location"
                title="Campus Location & Contact"
              >
                <i className="fa-solid fa-location-dot" aria-hidden="true"></i>
              </a>
            </div>
          </div>

          {/* Column 2: Explore */}
          <div className="footer-col">
            <h4>Explore</h4>
            <ul className="footer-links">
              <li>
                <Link to="/">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Home</span>
                </Link>
              </li>
              <li>
                <Link to="/officers">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Officers</span>
                </Link>
              </li>
              <li>
                <Link to="/announcements">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Announcements</span>
                </Link>
              </li>
              <li>
                <Link to="/resolutions">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Resolutions</span>
                </Link>
              </li>
              <li>
                <Link to="/feedback">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Feedback</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Learner Portals (Auth-Aware) */}
          <div className="footer-col">
            <h4>Learner Portals</h4>
            <ul className="footer-links">
              {studentProfile ? (
                <li>
                  <Link to="/student-dashboard">
                    <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                    <span>Student Dashboard</span>
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <button
                      type="button"
                      className="footer-link-btn"
                      onClick={() => openAccessGate('login')}
                    >
                      <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                      <span>Student Login</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-link-btn"
                      onClick={() => openAccessGate('register')}
                    >
                      <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                      <span>Register Account</span>
                    </button>
                  </li>
                </>
              )}
              <li>
                <Link to="/feedback">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Submit Feedback</span>
                </Link>
              </li>
              <li>
                <Link to={adminProfile ? '/admin/dashboard' : '/admin/login'}>
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  <span>Admin Portal</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Get in Touch + Back to Top */}
          <div className="footer-col">
            <h4>Get in Touch</h4>
            <ul className="footer-contact-list">
              <li>
                <span className="footer-contact-icon" aria-hidden="true">
                  <i className="fa-solid fa-location-dot"></i>
                </span>
                <span>Iloilo National High School, Luna St., La Paz, Iloilo City</span>
              </li>
              <li>
                <span className="footer-contact-icon" aria-hidden="true">
                  <i className="fa-solid fa-envelope"></i>
                </span>
                <a href="mailto:sslg@iloilonhs.edu.ph">sslg@iloilonhs.edu.ph</a>
              </li>
              <li>
                <span className="footer-contact-icon" aria-hidden="true">
                  <i className="fa-solid fa-clock"></i>
                </span>
                <span>Mon – Fri · 8:00 AM – 5:00 PM</span>
              </li>
            </ul>

            <button
              type="button"
              className="footer-top-btn"
              onClick={scrollToTop}
            >
              <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
              <span>Back to Top</span>
            </button>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copyright">
            &copy; 2026 Iloilo National High School Supreme Secondary Learner
            Government.
          </p>

          <div className="footer-devs">
            <span className="footer-devs-label">Developed by</span>
            <div className="dev-chips">
              {DEVELOPERS.map((dev) => (
                <a
                  key={dev.name}
                  className="dev-chip"
                  href={dev.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <i className="fa-solid fa-code" aria-hidden="true"></i>
                  <span>{dev.name}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
