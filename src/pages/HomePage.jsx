import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import OfficerGrid from '../components/OfficerGrid';

const HERO_SLIDES = [
  { src: '/assets/images/hero/hero-1.jpg', alt: 'INHS Campus', label: 'INHS Campus' },
  { src: '/assets/images/hero/hero-2.jpg', alt: 'SSLG Officers', label: 'SSLG Leadership' },
  { src: '/assets/images/hero/hero-3.jpg', alt: 'INHS Learners', label: 'Learner Community' },
];

function AnimatedStatCard({ icon, target, label, delayClass, isLiveValue = false }) {
  const cardRef = useRef(null);
  const [displayValue, setDisplayValue] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const animatedRef = useRef(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return undefined;

    let rafId = null;

    if (typeof IntersectionObserver === 'undefined') {
      rafId = window.requestAnimationFrame(() => {
        setRevealed(true);
        if (!isLiveValue && !animatedRef.current) {
          animatedRef.current = true;
          setDisplayValue(target);
        }
      });
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setRevealed(true);
            if (!isLiveValue && !animatedRef.current) {
              animatedRef.current = true;
              const duration = 2000;
              const startTime = performance.now();
              const tick = (now) => {
                const progress = Math.min((now - startTime) / duration, 1);
                setDisplayValue(Math.floor(progress * target));
                if (progress < 1) {
                  rafId = window.requestAnimationFrame(tick);
                } else {
                  setDisplayValue(target);
                }
              };
              rafId = window.requestAnimationFrame(tick);
            }
          }
        });
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [target, isLiveValue]);

  const valueToShow = isLiveValue ? target : displayValue;

  return (
    <div
      ref={cardRef}
      className={`stat-card reveal zoom ${delayClass}${revealed ? ' active' : ''}`}
    >
      <i className={icon}></i>
      <h2 className="counter">
        {typeof valueToShow === 'number' ? valueToShow.toLocaleString() : valueToShow}
      </h2>
      <p>{label}</p>
    </div>
  );
}

export default function HomePage() {
  const { studentProfile, adminProfile, openAccessGate } = useAuth();
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [statsHeadingRevealed, setStatsHeadingRevealed] = useState(false);
  const [totalVisits, setTotalVisits] = useState(1);
  const statsHeaderRef = useRef(null);

  const visitTxInFlightRef = useRef(false);

  // Hero slider auto-advance (restarts interval on slide change; stops while paused)
  useEffect(() => {
    if (isPaused) return undefined;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [slideIndex, isPaused]);

  // Statistics heading scroll reveal
  useEffect(() => {
    const el = statsHeaderRef.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      const rafId = window.requestAnimationFrame(() => setStatsHeadingRevealed(true));
      return () => window.cancelAnimationFrame(rafId);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStatsHeadingRevealed(true);
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Real-time website visits counter in Firestore (incremented once per browser session)
  useEffect(() => {
    const statsRef = doc(db, 'meta', 'website_statistics');

    const unsub = onSnapshot(
      statsRef,
      (snap) => {
        if (snap.exists() && typeof snap.data().total_visits === 'number') {
          setTotalVisits(snap.data().total_visits);
        }
      },
      () => {
        // fallback if rules/network not ready yet
      }
    );

    const countedKey = 'sslg_visit_counted';
    let alreadyCounted;
    try {
      alreadyCounted = sessionStorage.getItem(countedKey) === '1';
    } catch {
      alreadyCounted = false;
    }

    if (!alreadyCounted && !visitTxInFlightRef.current) {
      visitTxInFlightRef.current = true;
      runTransaction(db, async (tx) => {
        const snap = await tx.get(statsRef);
        if (!snap.exists()) {
          tx.set(statsRef, { total_visits: 1 });
        } else {
          const current = Number(snap.data().total_visits) || 0;
          tx.update(statsRef, { total_visits: current + 1 });
        }
      })
        .then(() => {
          try {
            sessionStorage.setItem(countedKey, '1');
          } catch {
            // ignore storage errors
          }
        })
        .catch(() => {
          // ignore transient errors so subsequent visits can retry
        })
        .finally(() => {
          visitTxInFlightRef.current = false;
        });
    }

    return () => unsub();
  }, []);

  const prevSlide = () =>
    setSlideIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const nextSlide = () => setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);

  return (
    <main>
      {/* HERO SECTION */}
      <section className="hero" tabIndex={-1}>
        <div className="hero-slider">
          {HERO_SLIDES.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              className={`slide${idx === slideIndex ? ' active' : ''}`}
              alt={slide.alt}
              loading="eager"
              decoding="async"
              fetchPriority={idx === 0 ? 'high' : 'auto'}
            />
          ))}
        </div>

        <div className="hero-overlay"></div>

        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="hero-eyebrow-dot" aria-hidden="true"></span>
            <span>SY 2026–2027 · Official INHS SSLG Portal</span>
          </div>

          <div className="hero-crests" aria-label="Iloilo National High School and SSLG crests">
            <img
              src="/assets/logos/inhs-logo.png"
              alt="INHS Logo"
              width={64}
              height={64}
              loading="eager"
              decoding="sync"
              fetchPriority="high"
            />
            <span className="hero-crest-divider" aria-hidden="true"></span>
            <img
              src="/assets/logos/sslg-logo.png"
              alt="SSLG Logo"
              width={64}
              height={64}
              loading="eager"
              decoding="sync"
              fetchPriority="high"
            />
          </div>

          <h1>Iloilo National High School</h1>
          <p className="hero-org">Supreme Secondary Learner Government</p>

          <p className="hero-subtitle">
            Leading with Integrity · Serving with Excellence · Empowering Every Learner
          </p>

          <p className="hero-motto">
            <span>Servire et Excellentia</span> — Service and Excellence
          </p>

          <div className="hero-actions">
            <Link to="/announcements" className="hero-cta hero-cta-primary">
              <span>Latest Announcements</span>
              <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>

            {studentProfile ? (
              <Link to="/student-dashboard" className="hero-cta hero-cta-secondary">
                <i className="fa-solid fa-id-card" aria-hidden="true"></i>
                <span>Student Dashboard</span>
              </Link>
            ) : adminProfile ? (
              <Link to="/admin/dashboard" className="hero-cta hero-cta-secondary">
                <i className="fa-solid fa-user-shield" aria-hidden="true"></i>
                <span>Admin Dashboard</span>
              </Link>
            ) : (
              <button
                type="button"
                className="hero-cta hero-cta-secondary"
                onClick={() => openAccessGate('login')}
              >
                <i className="fa-solid fa-user-graduate" aria-hidden="true"></i>
                <span>Student Portal</span>
              </button>
            )}
          </div>
        </div>

        <div className="hero-controls" role="region" aria-label="Hero slideshow controls">
          <button
            className="hero-ctrl-btn"
            type="button"
            aria-label="Previous slide"
            onClick={prevSlide}
          >
            <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>

          <div className="hero-progress-group" role="tablist" aria-label="Slide selector">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.alt}
                className={`hero-progress-pill${idx === slideIndex ? ' active' : ''}`}
                type="button"
                role="tab"
                aria-selected={idx === slideIndex}
                aria-label={`Show slide ${idx + 1}: ${slide.label}`}
                aria-current={idx === slideIndex ? 'true' : undefined}
                onClick={() => setSlideIndex(idx)}
              ></button>
            ))}
          </div>

          <button
            className="hero-ctrl-btn"
            type="button"
            aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
            aria-pressed={isPaused}
            title={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
            onClick={() => setIsPaused((prev) => !prev)}
          >
            <i
              className={isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'}
              aria-hidden="true"
            ></i>
          </button>

          <button
            className="hero-ctrl-btn"
            type="button"
            aria-label="Next slide"
            onClick={nextSlide}
          >
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>

          <span className="hero-slide-meta" aria-live="polite">
            0{slideIndex + 1} / 0{HERO_SLIDES.length} · {HERO_SLIDES[slideIndex].label}
          </span>
        </div>
      </section>

      {/* PRESIDENT'S WELCOME */}
      <section className="president-message">
        <div className="container president-container">
          <div className="president-image">
            <img
              src="/assets/images/officers/president.png"
              alt="SSLG President"
              loading="eager"
              decoding="async"
            />
          </div>

          <div className="president-content">
            <span className="section-tag">Message from the President</span>
            <h2>Welcome to INHS SSLG</h2>

            <div className="president-body">
              <span className="president-quote-mark" aria-hidden="true">
                “
              </span>

              <p>
                Mabuhay and welcome to the official website of the Iloilo National High
                School Supreme Secondary Learner Government.
              </p>

              <p>
                As your SSLG, we are committed to promoting student leadership, unity,
                inclusivity, and meaningful participation in every school activity. Our
                goal is to create opportunities that empower every learner and strengthen
                our school community.
              </p>

              <p>
                We invite you to stay informed through this website as we share
                announcements, projects, events, and accomplishments throughout the school
                year.
              </p>
            </div>

            <div className="president-signature">
              <span className="president-signature-mark" aria-hidden="true"></span>
              <h4>— SSLG President</h4>
            </div>
          </div>
        </div>
      </section>

      {/* STATISTICS */}
      <section className="statistics">
        <div className="section-header" ref={statsHeaderRef}>
          <h2 className={`reveal fade-up${statsHeadingRevealed ? ' active' : ''}`}>
            INHS SSLG in Numbers
          </h2>
          <p
            className={`reveal fade-up delay-1${statsHeadingRevealed ? ' active' : ''}`}
          >
            Making a difference through leadership, service, and student engagement.
          </p>
        </div>

        <div className="stats-container">
          <AnimatedStatCard
            icon="fa-solid fa-users"
            target={6000}
            label="Students Represented"
            delayClass="delay-1"
          />
          <AnimatedStatCard
            icon="fa-solid fa-calendar-check"
            target={25}
            label="Programs Conducted"
            delayClass="delay-2"
          />
          <AnimatedStatCard
            icon="fa-solid fa-trophy"
            target={40}
            label="Events Organized"
            delayClass="delay-3"
          />
          <AnimatedStatCard
            icon="fa-solid fa-handshake"
            target={12}
            label="Community Partners"
            delayClass="delay-4"
          />
          <AnimatedStatCard
            icon="fa-solid fa-eye"
            target={totalVisits}
            label="Total Website Visits"
            delayClass="delay-4"
            isLiveValue
          />
        </div>
      </section>

      <div className="wave-divider light-wave">
        <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
          <path
            fill="#ffffff"
            d="M0,96L80,90.7C160,85,320,75,480,64C640,53,800,43,960,48C1120,53,1280,75,1360,85.3L1440,96V120H0Z"
          ></path>
        </svg>
      </div>

      {/* FEATURED PROJECTS */}
      <section className="projects">
        <div className="section-header">
          <h2>Featured Projects</h2>
          <p>Empowering students through meaningful initiatives and community service.</p>
        </div>

        <div className="project-grid">
          <div className="project-card">
            <img
              src="/assets/images/projects/project-1.jpg"
              alt="Brigada Eskwela"
              loading="eager"
              decoding="async"
            />
            <div className="project-content">
              <h3>Brigada Eskwela</h3>
              <p>
                Supporting school readiness through volunteerism, teamwork, and community
                participation.
              </p>
            </div>
          </div>

          <div className="project-card">
            <img
              src="/assets/images/projects/project-2.jpg"
              alt="LakTun 2026"
              loading="eager"
              decoding="async"
            />
            <div className="project-content">
              <h3>LakTun 2026: DoraKada Adventure</h3>
              <p>
                Campus tour for newly enrolled Grade 7 and Grade 11 students.
              </p>
            </div>
          </div>

          <div className="project-card">
            <img
              src="/assets/images/projects/project-3.png"
              alt="Leadership Training"
              loading="eager"
              decoding="async"
            />
            <div className="project-content">
              <h3>Leadership Training</h3>
              <p>
                Developing future student leaders through workshops, seminars, and
                team-building activities.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section className="about">
        <div className="container about-container">
          <div className="about-image">
            <img
              src="/assets/images/campus/inhs-campus.jpg"
              alt="Iloilo National High School"
              loading="eager"
              decoding="async"
            />
          </div>

          <div className="about-content">
            <span className="section-tag">About INHS SSLG</span>
            <h2>Empowering Student Leaders. Inspiring Positive Change.</h2>
            <p>
              The Supreme Secondary Learner Government (SSLG) is the highest student
              governing body of Iloilo National High School. It serves as the official
              representative of the student body, promoting leadership, responsibility,
              collaboration, and meaningful participation in school governance.
            </p>

            <div className="about-features">
              <div>
                <i className="fa-solid fa-check-circle"></i>
                Student Leadership
              </div>
              <div>
                <i className="fa-solid fa-check-circle"></i>
                School Activities
              </div>
              <div>
                <i className="fa-solid fa-check-circle"></i>
                Community Service
              </div>
              <div>
                <i className="fa-solid fa-check-circle"></i>
                Student Welfare
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MISSION & VISION */}
      <section className="mission-values">
        <div className="section-header">
          <h2>Mission, Vision &amp; Core Values</h2>
          <p>
            Guided by integrity, leadership, and service in empowering every INHS learner.
          </p>
        </div>

        <div className="mvv-grid">
          <div className="mvv-card">
            <div className="mvv-icon">
              <i className="fa-solid fa-bullseye"></i>
            </div>
            <h3>Mission</h3>
            <p>
              To cultivate responsible, competent, and service-oriented student leaders
              who actively participate in school governance and community development.
            </p>
          </div>

          <div className="mvv-card">
            <div className="mvv-icon">
              <i className="fa-solid fa-eye"></i>
            </div>
            <h3>Vision</h3>
            <p>
              To become an exemplary student government that inspires excellence,
              integrity, unity, and positive transformation within the school community.
            </p>
          </div>

          <div className="mvv-card">
            <div className="mvv-icon">
              <i className="fa-solid fa-star"></i>
            </div>
            <h3>Core Values</h3>
            <ul>
              <li>Integrity</li>
              <li>Leadership</li>
              <li>Respect</li>
              <li>Service</li>
              <li>Excellence</li>
            </ul>
          </div>
        </div>
      </section>

      {/* OFFICERS PREVIEW */}
      <section className="officers-preview">
        <div className="section-header">
          <h2>Meet Our Student Leaders</h2>
          <p>Dedicated officers committed to serving every INHS learner.</p>
        </div>

        <OfficerGrid showBio={false} coreOnly={true} />

        <div className="officers-preview-actions">
          <Link to="/officers" className="officers-preview-more">
            View Full Officer Directory
            <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </Link>
        </div>
      </section>

      {/* CONTACT */}
      <section className="contact" id="contact">
        <div className="section-header">
          <h2>Contact Us</h2>
          <p>
            We&apos;d love to hear from you. Get in touch with the INHS Supreme Secondary
            Learner Government.
          </p>
        </div>

        <div className="contact-grid">
          <div className="contact-card">
            <h3>Get in Touch</h3>

            <div className="contact-item">
              <i className="fa-solid fa-location-dot"></i>
              <div>
                <h4>Address</h4>
                <p>
                  Iloilo National High School
                  <br />
                  Luna Street, La Paz, Iloilo City
                </p>
              </div>
            </div>

            <div className="contact-item">
              <i className="fa-solid fa-envelope"></i>
              <div>
                <h4>Email</h4>
                <p>sslg@iloilonhs.edu.ph</p>
              </div>
            </div>

            <div className="contact-item">
              <i className="fa-brands fa-facebook-f"></i>
              <div>
                <h4>Facebook</h4>
                <a
                  href="https://www.facebook.com/share/1BmS4zWeZz/"
                  target="_blank"
                  rel="noreferrer"
                >
                  INHS SSLG
                </a>
              </div>
            </div>

            <div className="contact-item">
              <i className="fa-solid fa-clock"></i>
              <div>
                <h4>Office Hours</h4>
                <p>
                  Monday – Friday
                  <br />
                  8:00 AM – 5:00 PM
                </p>
              </div>
            </div>
          </div>

          <div className="contact-card">
            <h3>Location</h3>
            <div className="map-placeholder">
              <iframe
                title="Iloilo National High School Location"
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3920.2527524343977!2d122.56195197451655!3d10.714978060325187!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x33aee51715346237%3A0xe0fcf2fbd63bf1a3!2sIloilo%20National%20High%20School!5e0!3m2!1sfil!2sph!4v1784395722753!5m2!1sfil!2sph"
                width="100%"
                height="350"
                style={{ border: 0, borderRadius: '18px' }}
                allowFullScreen
                loading="lazy"
              ></iframe>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
