import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_ANNOUNCEMENTS } from '../data/seedData';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
}

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState(DEFAULT_ANNOUNCEMENTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'announcements'), orderBy('published_at', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setLoading(false);
        if (snap.empty) {
          setAnnouncements(DEFAULT_ANNOUNCEMENTS);
          return;
        }
        setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {
        setLoading(false);
        setAnnouncements(DEFAULT_ANNOUNCEMENTS);
      }
    );
    return () => unsub();
  }, []);

  return (
    <main className="main-container announcements-page">
      <div className="section-header">
        <span className="section-tag">Official Updates</span>
        <h2>Announcements &amp; Advisories</h2>
        <p>
          Stay informed with official updates, schedules, and messages from the Iloilo
          National High School Supreme Secondary Learner Government.
        </p>
      </div>

      <section className="feed-section">
        <div className="section-title">
          <h2>
            <i className="fa-solid fa-clipboard-list"></i> Latest Announcements
          </h2>
          <span className="count-badge">
            {loading
              ? 'Loading...'
              : `${announcements.length} announcement${
                  announcements.length === 1 ? '' : 's'
                }`}
          </span>
        </div>

        <div className="card-stack" aria-live="polite">
          {announcements.length === 0 ? (
            <p className="announcement-empty">
              No announcements have been published yet.
            </p>
          ) : (
            announcements.map((item) => {
              const tagType = item.tag || 'general';
              return (
                <article
                  key={item.id}
                  className={`announcement-item${
                    tagType === 'urgent' ? ' urgent-border' : ''
                  }`}
                >
                  <div className="meta-row">
                    <span className={`tag ${tagType}`}>
                      {tagType === 'urgent'
                        ? 'Urgent'
                        : tagType === 'reminder'
                        ? 'Reminder'
                        : 'Announcement'}
                    </span>
                    <time className="date" dateTime={item.published_at}>
                      {formatDate(item.published_at)}
                    </time>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.content}</p>
                </article>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}
