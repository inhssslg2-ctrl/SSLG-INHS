import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_OFFICERS } from '../data/seedData';

export const OFFICER_TIER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'executive', label: 'Executive' },
  { id: 'officers', label: 'Officers' },
  { id: 'representatives', label: 'Representatives' },
  { id: 'advisers', label: 'Advisers' },
];

export const REPRESENTATIVE_GRADES = [
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
];

export const REPRESENTATIVE_PROGRAMS = [
  'SPSTE',
  'SPBE',
  'SPFLK',
  'STVEP',
  'SPS',
  'SPJ',
  'SPA',
  'PSSN',
  'OHSP',
];

export const OFFICER_POSITION_PRESETS = [
  {
    group: 'Executive Officers (Top 7)',
    items: [
      { label: 'President', order: 1 },
      { label: 'Vice President', order: 2 },
      { label: 'Secretary', order: 3 },
      { label: 'Treasurer', order: 4 },
      { label: 'Auditor', order: 5 },
      { label: 'Public Information Officer', order: 6 },
      { label: 'Protocol Officer', order: 7 },
    ],
  },
  {
    group: 'Grade Representatives',
    items: [
      { label: 'Grade 7 Representative', order: 10 },
      { label: 'Grade 8 Representative', order: 20 },
      { label: 'Grade 9 Representative', order: 30 },
      { label: 'Grade 10 Representative', order: 40 },
      { label: 'Grade 11 Representative', order: 50 },
      { label: 'Grade 12 Representative', order: 60 },
    ],
  },
  {
    group: 'Program Representatives',
    items: REPRESENTATIVE_PROGRAMS.map((program, idx) => ({
      label: `${program} Representative`,
      order: 70 + idx,
    })),
  },
  {
    group: 'Advisers',
    items: [{ label: 'SSLG Adviser', order: 90 }],
  },
];

/**
 * Normalize an officer portrait path so relative paths resolve from root
 * and missing paths fall back to the SSLG crest.
 */
export function normalizeOfficerImage(path) {
  if (!path) return '/assets/logos/sslg-logo.png';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('data:') ||
    path.startsWith('/')
  ) {
    return path;
  }
  return `/${path}`;
}

/**
 * True when an officer holds an SSLG Adviser / Moderator role.
 */
export function isAdviserPosition(position = '') {
  return /\b(adviser|advisor|co-?adviser|co-?advisor|moderator)\b/i.test(position);
}

/**
 * True when an officer holds the top President seat (excluding Vice President and Advisers).
 */
export function isPresidentPosition(position = '') {
  return (
    !isAdviserPosition(position) &&
    /\bpresident\b/i.test(position) &&
    !/\bvice\b/i.test(position)
  );
}

/**
 * Extract normalized Grade 7–12 label from a representative position title, or null if none.
 */
export function getRepresentativeGrade(position = '') {
  const match = String(position).match(
    /\b(?:grade|gr\.?|g)\s*(7|8|9|10|11|12)\b|\b(7|8|9|10|11|12)(?:th)?\s*grade\b/i
  );
  if (!match) return null;
  const num = match[1] || match[2];
  return num ? `Grade ${num}` : null;
}

/**
 * Extract normalized INHS special program label from a representative position title, or null if none.
 */
export function getRepresentativeProgram(position = '') {
  const raw = String(position);
  if (/\bSPSTE\b/i.test(raw)) return 'SPSTE';
  if (/\bSPBE\b/i.test(raw)) return 'SPBE';
  if (/\bSPFLK\b/i.test(raw)) return 'SPFLK';
  if (/\bSTVEP\b/i.test(raw)) return 'STVEP';
  if (/\bSPS\b/i.test(raw)) return 'SPS';
  if (/\bSPJ\b/i.test(raw)) return 'SPJ';
  if (/\b(SPA|ARTS)\b/i.test(raw)) return 'SPA';
  if (/\bPSSN\b/i.test(raw)) return 'PSSN';
  if (/\bOHSP\b/i.test(raw)) return 'OHSP';
  return null;
}

/**
 * Derive leadership tier from the officer's position title.
 */
export function getOfficerTier(position = '') {
  if (isAdviserPosition(position)) {
    return 'advisers';
  }
  if (
    getRepresentativeGrade(position) !== null ||
    getRepresentativeProgram(position) !== null ||
    /\b(rep|representative|senator|councilor|level\s*rep)\b/i.test(position)
  ) {
    return 'representatives';
  }
  if (
    /\b(president|vice[\s-]*president|vp|secretary|treasurer|auditor|public\s+information\s+officer|pio|protocol\s+officer)\b/i.test(
      position
    )
  ) {
    return 'executive';
  }
  return 'officers';
}

/**
 * True for core student government officers (Executive + Officers),
 * excluding grade-level representatives and faculty advisers.
 */
export function isCoreOfficer(officer) {
  const tier = getOfficerTier(officer?.position || '');
  return tier === 'executive' || tier === 'officers';
}

/**
 * Map a position title to its badge visual variant.
 */
export function getOfficerBadgeVariant(position = '') {
  if (isAdviserPosition(position)) return 'adviser';
  if (isPresidentPosition(position)) return 'gold';
  const tier = getOfficerTier(position);
  if (tier === 'executive') return 'executive';
  if (tier === 'representatives') return 'rep';
  return 'officer';
}

/**
 * True when an officer has a dedicated custom photo (not empty or generic crest fallback).
 */
export function hasOfficerPhoto(imagePath = '') {
  const raw = String(imagePath || '').trim();
  return Boolean(raw && !raw.includes('sslg-logo.png'));
}

/**
 * Compute 1–2 uppercase initials from an officer's full name.
 */
export function getOfficerInitials(fullName = '') {
  const cleaned = String(fullName || '')
    .trim()
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'SL';
  if (cleaned.length === 1) {
    return cleaned[0].slice(0, 2).toUpperCase();
  }
  return `${cleaned[0][0]}${cleaned[cleaned.length - 1][0]}`.toUpperCase();
}

/**
 * Subscribe to the live Firestore `profiles` collection ordered by `display_order`,
 * falling back to `DEFAULT_OFFICERS` if empty, errored, or timed out.
 */
export function useOfficers() {
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let resolved = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!resolved) {
        resolved = true;
        setOfficers(DEFAULT_OFFICERS);
        setLoading(false);
      }
    }, 4000);

    const q = query(collection(db, 'profiles'), orderBy('display_order', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        resolved = true;
        window.clearTimeout(fallbackTimer);
        if (snap.empty) {
          setOfficers(DEFAULT_OFFICERS);
        } else {
          setOfficers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }
        setLoading(false);
      },
      () => {
        resolved = true;
        window.clearTimeout(fallbackTimer);
        setOfficers(DEFAULT_OFFICERS);
        setLoading(false);
      }
    );

    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  return { officers, loading };
}
