import { useState } from 'react';
import OfficerProfileModal from './OfficerProfileModal';
import {
  getOfficerBadgeVariant,
  normalizeOfficerImage,
  useOfficers,
} from '../utils/officers';

function OfficerGridContent({
  officers,
  loading,
  showBio,
  onSelectOfficer,
  variant,
}) {
  const [internalSelected, setInternalSelected] = useState(null);
  const managesOwnModal = typeof onSelectOfficer !== 'function';
  const handleSelect = managesOwnModal ? setInternalSelected : onSelectOfficer;
  const gridClass = `officer-grid${variant === 'directory' ? ' is-directory' : ''}`;

  if (loading) {
    return (
      <div className={gridClass} aria-busy="true" aria-label="Loading officers">
        {[1, 2, 3].map((slot) => (
          <div className="officer-card is-skeleton" key={slot} aria-hidden="true">
            <div className="officer-skeleton officer-skeleton-media"></div>
            <div className="officer-card-body">
              <div className="officer-skeleton officer-skeleton-badge"></div>
              <div className="officer-skeleton officer-skeleton-title"></div>
              {showBio && (
                <>
                  <div className="officer-skeleton officer-skeleton-line"></div>
                  <div className="officer-skeleton officer-skeleton-line is-short"></div>
                </>
              )}
              <div className="officer-skeleton officer-skeleton-cta"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <div className={gridClass} aria-live="polite">
        {officers.map((officer) => {
          const badgeVariant = getOfficerBadgeVariant(officer.position);
          const bioPreview =
            officer.bio?.trim() ||
            `Serving the INHS learner community as ${officer.position || 'an SSLG Officer'}.`;

          return (
            <article
              className={`officer-card${variant === 'directory' ? ' is-directory' : ''}`}
              key={officer.id}
            >
              <button
                type="button"
                className="officer-card-trigger"
                onClick={() => handleSelect(officer)}
                aria-label={`View profile of ${officer.full_name || 'SSLG Officer'}, ${
                  officer.position || 'Officer'
                }`}
              >
                <div className="officer-card-media">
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
                <div className="officer-card-body">
                  <span className={`officer-role-badge is-${badgeVariant}`}>
                    {badgeVariant === 'gold' && (
                      <i className="fa-solid fa-crown" aria-hidden="true"></i>
                    )}
                    {officer.position || 'SSLG Officer'}
                  </span>
                  <h3>{officer.full_name || 'SSLG Officer'}</h3>
                  {showBio && <p className="officer-bio-preview">{bioPreview}</p>}
                  <div className="officer-card-footer">
                    <span className="officer-card-cta">
                      View Profile <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </span>
                  </div>
                </div>
              </button>
            </article>
          );
        })}
      </div>

      {managesOwnModal && (
        <OfficerProfileModal
          officer={internalSelected}
          officers={officers}
          onClose={() => setInternalSelected(null)}
          onSelectOfficer={setInternalSelected}
        />
      )}
    </>
  );
}

function ConnectedOfficerGrid(props) {
  const { officers, loading } = useOfficers();
  return <OfficerGridContent {...props} officers={officers} loading={loading} />;
}

export default function OfficerGrid({
  showBio = false,
  officersOverride = null,
  loadingOverride = false,
  onSelectOfficer = null,
  variant = 'preview',
}) {
  if (officersOverride !== null) {
    return (
      <OfficerGridContent
        officers={officersOverride}
        loading={loadingOverride}
        showBio={showBio}
        onSelectOfficer={onSelectOfficer}
        variant={variant}
      />
    );
  }

  return (
    <ConnectedOfficerGrid
      showBio={showBio}
      onSelectOfficer={onSelectOfficer}
      variant={variant}
    />
  );
}
