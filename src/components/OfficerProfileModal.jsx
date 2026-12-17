import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { getOfficerBadgeVariant, normalizeOfficerImage } from '../utils/officers';

export default function OfficerProfileModal({
  officer,
  officers = [],
  onClose,
  onSelectOfficer,
}) {
  const closeBtnRef = useRef(null);

  const currentIndex = officer
    ? officers.findIndex((item) => item.id === officer.id)
    : -1;
  const canNavigate = officers.length > 1 && currentIndex !== -1 && typeof onSelectOfficer === 'function';

  useEffect(() => {
    if (!officer) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (!canNavigate) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const prevIndex = (currentIndex - 1 + officers.length) % officers.length;
        onSelectOfficer(officers[prevIndex]);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const nextIndex = (currentIndex + 1) % officers.length;
        onSelectOfficer(officers[nextIndex]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [officer, officers, currentIndex, canNavigate, onClose, onSelectOfficer]);

  if (!officer) return null;

  const badgeVariant = getOfficerBadgeVariant(officer.position);
  const bioText =
    officer.bio?.trim() ||
    `Dedicated student leader serving the Iloilo National High School learner community as ${
      officer.position || 'an SSLG Officer'
    }.`;

  const goPrevious = () => {
    if (!canNavigate) return;
    const prevIndex = (currentIndex - 1 + officers.length) % officers.length;
    onSelectOfficer(officers[prevIndex]);
  };

  const goNext = () => {
    if (!canNavigate) return;
    const nextIndex = (currentIndex + 1) % officers.length;
    onSelectOfficer(officers[nextIndex]);
  };

  return (
    <div
      className="officer-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="officer-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="officer-modal-title"
      >
        <button
          ref={closeBtnRef}
          type="button"
          className="officer-modal-close"
          onClick={onClose}
          aria-label="Close officer profile"
        >
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>

        <div className="officer-modal-media">
          <img
            src={normalizeOfficerImage(officer.image_path)}
            alt={`${officer.full_name || 'SSLG Officer'} - ${officer.position || 'Officer'}`}
            loading="eager"
            decoding="async"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/logos/sslg-logo.png';
            }}
          />
        </div>

        <div className="officer-modal-body">
          <div className="officer-modal-meta">
            <span className={`officer-role-badge is-${badgeVariant}`}>
              <i
                className={badgeVariant === 'gold' ? 'fa-solid fa-crown' : 'fa-solid fa-id-badge'}
                aria-hidden="true"
              ></i>
              {officer.position || 'SSLG Officer'}
            </span>
            <span className="officer-modal-kicker">INHS SSLG · SY 2026–2027</span>
          </div>

          <h2 id="officer-modal-title">{officer.full_name || 'SSLG Officer'}</h2>

          <div className="officer-modal-bio-scroll">
            <p>{bioText}</p>
          </div>

          <div className="officer-modal-footer">
            <Link
              to="/feedback"
              className="officer-modal-feedback-link"
              onClick={onClose}
            >
              Send Feedback
              <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>

            {canNavigate && (
              <div className="officer-modal-nav" aria-label="Browse officers">
                <button
                  type="button"
                  className="officer-modal-nav-btn"
                  onClick={goPrevious}
                  aria-label="Previous officer"
                >
                  <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
                </button>
                <span className="officer-modal-counter" aria-live="polite">
                  {currentIndex + 1} / {officers.length}
                </span>
                <button
                  type="button"
                  className="officer-modal-nav-btn"
                  onClick={goNext}
                  aria-label="Next officer"
                >
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
