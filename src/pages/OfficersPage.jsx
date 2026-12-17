import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import OfficerAvatar from '../components/OfficerAvatar';
import OfficerGrid from '../components/OfficerGrid';
import OfficerProfileModal from '../components/OfficerProfileModal';
import {
  OFFICER_TIER_FILTERS,
  REPRESENTATIVE_GRADES,
  REPRESENTATIVE_PROGRAMS,
  getOfficerTier,
  getRepresentativeGrade,
  getRepresentativeProgram,
  isCoreOfficer,
  isPresidentPosition,
  useOfficers,
} from '../utils/officers';

export default function OfficersPage() {
  const { officers, loading } = useOfficers();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTier, setActiveTier] = useState('all');
  const [activeRepFilter, setActiveRepFilter] = useState('all');
  const [selectedOfficer, setSelectedOfficer] = useState(null);

  const tierCounts = useMemo(() => {
    const counts = {
      all: officers.length,
      executive: 0,
      officers: 0,
      representatives: 0,
      advisers: 0,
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

  const featuredOfficer = useMemo(() => {
    const core = officers.filter(isCoreOfficer);
    if (core.length > 0) {
      return core.find((o) => isPresidentPosition(o.position)) || core[0];
    }
    return officers[0] || null;
  }, [officers]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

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

  const { coreMatched, repsMatched, advisersMatched } = useMemo(() => {
    const core = [];
    const reps = [];
    const advisers = [];
    filteredOfficers.forEach((officer) => {
      const tier = getOfficerTier(officer.position);
      if (tier === 'advisers') {
        advisers.push(officer);
      } else if (tier === 'representatives') {
        reps.push(officer);
      } else {
        core.push(officer);
      }
    });
    return { coreMatched: core, repsMatched: reps, advisersMatched: advisers };
  }, [filteredOfficers]);

  const showSpotlight =
    !loading &&
    Boolean(featuredOfficer) &&
    isCoreOfficer(featuredOfficer) &&
    !trimmedQuery &&
    (effectiveTier === 'all' || effectiveTier === getOfficerTier(featuredOfficer.position));

  const coreGridOfficers = useMemo(() => {
    if (!showSpotlight || !featuredOfficer) return coreMatched;
    return coreMatched.filter((officer) => officer.id !== featuredOfficer.id);
  }, [coreMatched, showSpotlight, featuredOfficer]);

  const { visibleRepFilters, hasGradeReps, hasProgramReps } = useMemo(() => {
    const gradeCounts = {};
    const programCounts = {};
    REPRESENTATIVE_GRADES.forEach((g) => {
      gradeCounts[g] = 0;
    });
    REPRESENTATIVE_PROGRAMS.forEach((p) => {
      programCounts[p] = 0;
    });

    let otherCount = 0;
    let gradeAny = false;
    let programAny = false;

    repsMatched.forEach((rep) => {
      const grade = getRepresentativeGrade(rep.position);
      const program = getRepresentativeProgram(rep.position);
      if (grade) {
        gradeCounts[grade] += 1;
        gradeAny = true;
      }
      if (program) {
        programCounts[program] += 1;
        programAny = true;
      }
      if (!grade && !program) {
        otherCount += 1;
      }
    });

    const list = [{ id: 'all', label: 'All', count: repsMatched.length }];
    REPRESENTATIVE_GRADES.forEach((grade) => {
      if (gradeCounts[grade] > 0) {
        list.push({ id: `grade:${grade}`, label: grade, count: gradeCounts[grade] });
      }
    });
    REPRESENTATIVE_PROGRAMS.forEach((program) => {
      if (programCounts[program] > 0) {
        list.push({
          id: `program:${program}`,
          label: program,
          count: programCounts[program],
        });
      }
    });
    if (otherCount > 0) {
      list.push({ id: 'other', label: 'Other', count: otherCount });
    }

    return {
      visibleRepFilters: list,
      hasGradeReps: gradeAny,
      hasProgramReps: programAny,
    };
  }, [repsMatched]);

  const effectiveRepFilter = useMemo(() => {
    if (
      activeRepFilter !== 'all' &&
      !visibleRepFilters.some((item) => item.id === activeRepFilter)
    ) {
      return 'all';
    }
    return activeRepFilter;
  }, [activeRepFilter, visibleRepFilters]);

  const visibleReps = useMemo(() => {
    if (effectiveRepFilter === 'all') return repsMatched;
    if (effectiveRepFilter === 'other') {
      return repsMatched.filter(
        (rep) =>
          getRepresentativeGrade(rep.position) === null &&
          getRepresentativeProgram(rep.position) === null
      );
    }
    if (effectiveRepFilter.startsWith('grade:')) {
      const targetGrade = effectiveRepFilter.slice('grade:'.length);
      return repsMatched.filter(
        (rep) => getRepresentativeGrade(rep.position) === targetGrade
      );
    }
    if (effectiveRepFilter.startsWith('program:')) {
      const targetProgram = effectiveRepFilter.slice('program:'.length);
      return repsMatched.filter(
        (rep) => getRepresentativeProgram(rep.position) === targetProgram
      );
    }
    return repsMatched;
  }, [repsMatched, effectiveRepFilter]);

  const modalList = useMemo(() => {
    const ordered = [
      ...(showSpotlight && featuredOfficer ? [featuredOfficer] : []),
      ...coreGridOfficers,
      ...visibleReps,
      ...advisersMatched,
    ];
    const seen = new Set();
    return ordered.filter((item) => {
      if (!item || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [showSpotlight, featuredOfficer, coreGridOfficers, visibleReps, advisersMatched]);

  const featuredBio =
    featuredOfficer?.bio?.trim() ||
    'Committed to leading the Iloilo National High School learner body with integrity, unity, and inclusive service throughout the school year.';

  const resetFilters = () => {
    setSearchQuery('');
    setActiveTier('all');
    setActiveRepFilter('all');
  };

  const hasAnyVisibleResults =
    showSpotlight ||
    coreGridOfficers.length > 0 ||
    repsMatched.length > 0 ||
    advisersMatched.length > 0;

  const countBadgeLabel = loading
    ? 'Loading Council...'
    : tierCounts.representatives > 0 || tierCounts.advisers > 0
      ? `${officers.length} Council Members`
      : `${officers.length} Active ${officers.length === 1 ? 'Officer' : 'Officers'}`;

  const repsSectionTitle =
    hasGradeReps && hasProgramReps
      ? 'Grade & Program Representatives'
      : hasProgramReps
        ? 'Program Representatives'
        : 'Grade-Level Representatives';

  return (
    <main className="officers-page">
      <div className="officers-container">
        <header className="section-header officers-header">
          <span className="section-tag">SY 2026–2027 · INHS SSLG</span>
          <h1>Our Student Leaders</h1>
          <p>
            Meet the dedicated executive officers, grade &amp; program representatives, and
            advisers serving the Iloilo National High School learner community.
          </p>

          <div className="officers-meta-bar">
            <span className="officers-meta-pill">
              <i className="fa-solid fa-users" aria-hidden="true"></i>
              {countBadgeLabel}
            </span>
            <span className="officers-meta-pill is-subtle">
              <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
              Supreme Secondary Learner Government
            </span>
          </div>
        </header>

        <section className="officers-toolbar" aria-label="Search and filter officers">
          <div className="officers-search">
            <i
              className="fa-solid fa-magnifying-glass officers-search-icon"
              aria-hidden="true"
            ></i>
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
                  onClick={() => {
                    setActiveTier(filter.id);
                    if (filter.id !== 'representatives' && filter.id !== 'all') {
                      setActiveRepFilter('all');
                    }
                  }}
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
          <section className="officer-spotlight" aria-label="Executive Spotlight">
            <div className="officer-spotlight-media">
              <OfficerAvatar officer={featuredOfficer} variant="portrait" />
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

        {coreGridOfficers.length > 0 && (
          <div className="officers-grid-heading">
            <span>
              {tierCounts.officers > 0
                ? 'Executive & Council Directory'
                : 'Executive Officers'}
            </span>
            <small>
              {coreGridOfficers.length}{' '}
              {coreGridOfficers.length === 1 ? 'officer' : 'officers'}
            </small>
          </div>
        )}

        {(loading || coreGridOfficers.length > 0) && (
          <OfficerGrid
            showBio={true}
            variant="directory"
            officersOverride={coreGridOfficers}
            loadingOverride={loading}
            onSelectOfficer={setSelectedOfficer}
          />
        )}

        {!loading && repsMatched.length > 0 && (
          <section
            className="officers-reps-section"
            aria-label={repsSectionTitle}
          >
            <div className="officers-grid-heading">
              <span>{repsSectionTitle}</span>
              <small>
                {effectiveRepFilter !== 'all'
                  ? `${visibleReps.length} of ${repsMatched.length} representatives`
                  : `${repsMatched.length} ${
                      repsMatched.length === 1 ? 'representative' : 'representatives'
                    }`}
              </small>
            </div>

            {visibleRepFilters.length > 2 && (
              <div
                className="reps-grade-tabs"
                role="group"
                aria-label="Filter representatives by grade or program"
              >
                {visibleRepFilters.map((item) => {
                  const isActive = effectiveRepFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`reps-grade-tab${isActive ? ' is-active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => setActiveRepFilter(item.id)}
                    >
                      <span>{item.label}</span>
                      <span className="filter-count">{item.count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="reps-grid" aria-live="polite">
              {visibleReps.map((rep) => (
                <article className="rep-card" key={rep.id}>
                  <button
                    type="button"
                    className="rep-card-trigger"
                    onClick={() => setSelectedOfficer(rep)}
                    aria-label={`View profile of ${rep.full_name || 'Representative'}, ${
                      rep.position || 'Representative'
                    }`}
                  >
                    <div className="rep-card-avatar">
                      <OfficerAvatar officer={rep} variant="compact" />
                    </div>
                    <div className="rep-card-info">
                      <span className="officer-role-badge is-rep">
                        {rep.position || 'Representative'}
                      </span>
                      <h3>{rep.full_name || 'SSLG Representative'}</h3>
                      <span className="rep-card-cta">
                        View Profile
                        <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      </span>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {!loading && advisersMatched.length > 0 && (
          <section className="officers-advisers-section" aria-label="SSLG Advisers">
            <div className="officers-grid-heading">
              <span>SSLG Advisers</span>
              <small>
                {advisersMatched.length}{' '}
                {advisersMatched.length === 1 ? 'adviser' : 'advisers'}
              </small>
            </div>

            <div className="advisers-grid">
              {advisersMatched.map((adviser) => {
                const bioPreview =
                  adviser.bio?.trim() ||
                  'Guiding and mentoring INHS student leaders toward responsible, inclusive school governance.';
                return (
                  <article className="adviser-card" key={adviser.id}>
                    <button
                      type="button"
                      className="adviser-card-trigger"
                      onClick={() => setSelectedOfficer(adviser)}
                      aria-label={`View profile of ${adviser.full_name || 'SSLG Adviser'}, ${
                        adviser.position || 'SSLG Adviser'
                      }`}
                    >
                      <div className="adviser-card-media">
                        <OfficerAvatar officer={adviser} variant="portrait" />
                      </div>
                      <div className="adviser-card-info">
                        <span className="officer-role-badge is-adviser">
                          <i className="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
                          {adviser.position || 'SSLG Adviser'}
                        </span>
                        <h3>{adviser.full_name || 'SSLG Adviser'}</h3>
                        <p className="adviser-bio-preview">{bioPreview}</p>
                        <span className="officer-card-cta">
                          View Profile
                          <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                        </span>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {!loading && !hasAnyVisibleResults && (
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
        officers={modalList}
        onClose={() => setSelectedOfficer(null)}
        onSelectOfficer={setSelectedOfficer}
      />
    </main>
  );
}
