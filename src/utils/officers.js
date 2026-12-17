import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_OFFICERS } from '../data/seedData';

export const OFFICER_TIER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'executive', label: 'Executive' },
  { id: 'officers', label: 'Officers' },
  { id: 'representatives', label: 'Representatives' },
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
 * True when an officer holds the top President seat (excluding Vice President).
 */
export function isPresidentPosition(position = '') {
  return /\bpresident\b/i.test(position) && !/\bvice\b/i.test(position);
}

/**
 * Derive leadership tier from the officer's position title.
 */
export function getOfficerTier(position = '') {
  if (/\b(president|vice[\s-]*president|vp)\b/i.test(position)) {
    return 'executive';
  }
  if (/\b(rep|representative|grade\s*\d+|g\d+|senator|councilor|level\s*rep)\b/i.test(position)) {
    return 'representatives';
  }
  return 'officers';
}

/**
 * Map a position title to its badge visual variant.
 */
export function getOfficerBadgeVariant(position = '') {
  if (isPresidentPosition(position)) return 'gold';
  const tier = getOfficerTier(position);
  if (tier === 'executive') return 'executive';
  if (tier === 'representatives') return 'rep';
  return 'officer';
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
