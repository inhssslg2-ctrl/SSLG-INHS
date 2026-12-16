import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_RESOLUTIONS } from '../data/seedData';

function formatResolutionDate(value) {
  if (!value) return '';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
}

export default function ResolutionsPage() {
  const [resolutions, setResolutions] = useState(DEFAULT_RESOLUTIONS);

  useEffect(() => {
    const q = query(collection(db, 'resolutions'), orderBy('passed_at', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setResolutions(DEFAULT_RESOLUTIONS);
          return;
        }
        setResolutions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {
        setResolutions(DEFAULT_RESOLUTIONS);
      }
    );
    return () => unsub();
  }, []);

  return (
    <main className="resolutions-page">
      <section className="resolutions-section">
        <div className="section-header">
          <span className="section-tag">Official records</span>
          <h2>Resolutions Passed</h2>
          <p>
            View the approved resolutions adopted by the INHS Supreme Secondary Learner
            Government.
          </p>
        </div>

        <div className="resolution-list" aria-live="polite">
          {resolutions.length === 0 ? (
            <p className="resolution-empty">No resolutions have been published yet.</p>
          ) : (
            resolutions.map((item) => (
              <article className="resolution-card" key={item.id}>
                <div className="resolution-meta">
                  <span>
                    <i className="fa-solid fa-file-signature" aria-hidden="true"></i>
                    {item.resolution_number}
                  </span>
                  <time dateTime={item.passed_at}>
                    Passed {formatResolutionDate(item.passed_at)}
                  </time>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
