import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import OfficerGrid from '../components/OfficerGrid';
import OfficerProfileModal from '../components/OfficerProfileModal';
import {
  OFFICER_TIER_FILTERS,
  getOfficerTier,
  isPresidentPosition,
  normalizeOfficerImage,
  useOfficers,
} from '../utils/officers';

export default function OfficersPage() {
  const { officers, loading } = useOfficers();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTier, setActiveTier] = useState('all');
  const [selectedOfficer, setSelectedOfficer] = useState(null);

  const featuredOfficer = useMemo(() => {
    if (!officers.length) return null;
    return officers.find((o) => isPresidentPosition(o.position)) || officers[0];
  }, [officers]);

  const tierCounts = useMemo(() => {
    const counts = {
      all: officers.length,
      executive: 0,
      officers: 0,
      representatives: 0,
    };
    officers.forEach((officer) => {
      const tier = getOfficerTier(officer.position);
      counts[tier] = (counts[tier] || 0) + 1;
    });
    return counts;
  }, [officers]);

  const visibleFilters = useMemo(
    () => OFFICER_TIER_FILTERS.filter((f) => f.id === 'all' || tierCounts[f.id] > 0),
    [tierCounts]
  );

  const effectiveTier = useMemo(() => {
    if (activeTier !== 'all' && !visibleFilters.some((f) => f.id === activeTier)) {
      return 'all';
    }
    return activeTier;
  }, [activeTier, visibleFilters]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const showSpotlight =
    !loading &&
    Boolean(featuredOfficer) &&
    !trimmedQuery &&
    (effectiveTier === 'all' || effectiveTier === getOfficerTier(featuredOfficer.position));

  const filteredOfficers = useMemo(() => {
    return officers.filter((officer) => {
      const matchesTier =
        effectiveTier === 'all' || getOfficerTier(officer.position) === effectiveTier;
      if (!matchesTier) return false;
      if (!trimmedQuery) return true;
      const hay = `${officer.full_name || ''} ${officer.position || ''} ${
        officer.bio || ''
      }`.toLowerCase();
      return hay.includes(trimmedQuery);
    });
  }, [officers, effectiveTier, trimmedQuery]);

  const gridOfficers = useMemo(() => {
    if (!showSpotlight || !featuredOfficer) return filteredOfficers;
    return filteredOfficers.filter((officer) => officer.id !== featuredOfficer.id);
  }, [filteredOfficers, showSpotlight, featuredOfficer]);

  const featuredBio =
    featuredOfficer?.bio?.trim() ||
    'Committed to leading the Iloilo National High School learner body with integrity, unity, and inclusive service throughout the school year.';

  const resetFilters = () => {
    setSearchQuery('');
    setActiveTier('all');
  };

  return (
    <main className="officers-page">
      <div className="officers-container">
        <header className="section-header officers-header">
          <span className="section-tag">SY 2026–2027 · INHS SSLG</span>
          <h1>Our Student Leaders</h1>
          <p>
            Meet the dedicated officers representing and serving the Iloilo National High School
            learner community.
          </p>

          <div className="officers-meta-bar">
            <span className="officers-meta-pill">
              <i className="fa-solid fa-users" aria-hidden="true"></i>
              {loading
                ? 'Loading Council...'
                : `${officers.length} Active ${officers.length === 1 ? 'Officer' : 'Officers'}`}
            </span>
            <span className="officers-meta-pill is-subtle">
              <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
              Supreme Secondary Learner Government
            </span>
          </div>
        </header>

        <section className="officers-toolbar" aria-label="Search and filter officers">
          <div className="officers-search">
            <i className="fa-solid fa-magnifying-glass officers-search-icon" aria-hidden="true"></i>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or position..."
              aria-label="Search officers"
            />
            {searchQuery && (
              <button
                type="button"
                className="officers-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            )}
          </div>

          <div
            className="officers-filters"
            role="group"
            aria-label="Filter officers by leadership tier"
          >
            {visibleFilters.map((filter) => {
              const isActive = effectiveTier === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  className={`officers-filter-chip${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveTier(filter.id)}
                >
                  <span>{filter.label}</span>
                  <span className="filter-count">{tierCounts[filter.id] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </section>

        {loading && (
          <section className="officer-spotlight is-skeleton" aria-hidden="true">
            <div className="officer-spotlight-media">
              <div className="officer-skeleton officer-skeleton-spotlight-img"></div>
            </div>
            <div className="officer-spotlight-content">
              <div className="officer-skeleton officer-skeleton-badge"></div>
              <div className="officer-skeleton officer-skeleton-spotlight-title"></div>
              <div className="officer-skeleton officer-skeleton-line"></div>
              <div className="officer-skeleton officer-skeleton-line"></div>
              <div className="officer-skeleton officer-skeleton-line is-short"></div>
              <div className="officer-skeleton officer-skeleton-btn"></div>
            </div>
          </section>
        )}

        {showSpotlight && featuredOfficer && (
          <section
            className="officer-spotlight"
            aria-label="Executive Spotlight"
          >
            <div className="officer-spotlight-media">
              <img
                src={normalizeOfficerImage(featuredOfficer.image_path)}
                alt={`${featuredOfficer.full_name || 'SSLG President'} - ${
                  featuredOfficer.position || 'President'
                }`}
                loading="eager"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/assets/logos/sslg-logo.png';
                }}
              />
            </div>

            <div className="officer-spotlight-content">
              <div className="officer-spotlight-eyebrow">
                <span className="officer-role-badge is-gold">
                  <i className="fa-solid fa-crown" aria-hidden="true"></i>
                  {featuredOfficer.position || 'President'}
                </span>
                <span className="spotlight-kicker">Executive Spotlight</span>
              </div>

              <h2>{featuredOfficer.full_name || 'SSLG President'}</h2>
              <p className="officer-spotlight-bio">{featuredBio}</p>

              <div className="officer-spotlight-actions">
                <button
                  type="button"
                  className="officer-spotlight-btn"
                  onClick={() => setSelectedOfficer(featuredOfficer)}
                >
                  View Full Profile
                  <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </section>
        )}

        {showSpotlight && gridOfficers.length > 0 && (
          <div className="officers-grid-heading">
            <span>Executive &amp; Council Directory</span>
            <small>
              {gridOfficers.length} {gridOfficers.length === 1 ? 'officer' : 'officers'}
            </small>
          </div>
        )}

        {(loading || gridOfficers.length > 0) && (
          <OfficerGrid
            showBio={true}
            variant="directory"
            officersOverride={gridOfficers}
            loadingOverride={loading}
            onSelectOfficer={setSelectedOfficer}
          />
        )}

        {!loading && !showSpotlight && gridOfficers.length === 0 && (
          <div className="officers-empty" role="status">
            <div className="officers-empty-icon">
              <i className="fa-solid fa-user-magnifying-glass" aria-hidden="true"></i>
            </div>
            <h2>No matching officers found</h2>
            <p>
              Try adjusting your search query or switching back to all leadership tiers.
            </p>
            <button
              type="button"
              className="officers-empty-reset"
              onClick={resetFilters}
            >
              Reset Filters
            </button>
          </div>
        )}

        <section className="officers-cta-banner" aria-label="Student feedback callout">
          <div className="officers-cta-copy">
            <span className="officers-cta-eyebrow">Learner Voice</span>
            <h2>Have a suggestion or concern for your officers?</h2>
            <p>
              Share your ideas, report campus concerns, or follow up on student initiatives
              directly through the SSLG Feedback Desk.
            </p>
          </div>

          <div className="officers-cta-actions">
            <Link to="/feedback" className="officers-cta-primary">
              Submit Feedback
              <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>
            <Link to="/resolutions" className="officers-cta-secondary">
              View Resolutions
            </Link>
          </div>
        </section>
      </div>

      <OfficerProfileModal
        officer={selectedOfficer}
        officers={filteredOfficers}
        onClose={() => setSelectedOfficer(null)}
        onSelectOfficer={setSelectedOfficer}
      />
    </main>
  );
}
