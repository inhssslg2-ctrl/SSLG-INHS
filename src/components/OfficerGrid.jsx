import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_OFFICERS } from '../data/seedData';

function normalizeImagePath(path) {
  if (!path) return '/assets/logos/sslg-logo.png';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:') || path.startsWith('/')) {
    return path;
  }
  return `/${path}`;
}

export default function OfficerGrid({ showBio = false }) {
  const [officers, setOfficers] = useState(DEFAULT_OFFICERS);

  useEffect(() => {
    const q = query(collection(db, 'profiles'), orderBy('display_order', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setOfficers(DEFAULT_OFFICERS);
          return;
        }
        setOfficers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {
        setOfficers(DEFAULT_OFFICERS);
      }
    );
    return () => unsub();
  }, []);

  return (
    <div className="officer-grid" aria-live="polite">
      {officers.map((officer) => (
        <article className="officer-card" key={officer.id}>
          <img
            src={normalizeImagePath(officer.image_path)}
            alt={`${officer.full_name || 'SSLG Officer'} - ${officer.position || 'Officer'}`}
            loading="eager"
            decoding="async"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/logos/sslg-logo.png';
            }}
          />
          <h3>{officer.full_name}</h3>
          <span>{officer.position}</span>
          {showBio && officer.bio && <p className="officer-bio">{officer.bio}</p>}
        </article>
      ))}
    </div>
  );
}
