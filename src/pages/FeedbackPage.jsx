import { useState } from 'react';
import { addDoc, collection, doc, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

const FEEDBACK_LIMIT = 5;

export default function FeedbackPage() {
  const { studentProfile, adminProfile, openAccessGate } = useAuth();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState({ message: '', type: '' });

  const isStudent = Boolean(studentProfile) && !adminProfile;
  const usedCount = Number(studentProfile?.feedback_count) || 0;
  const remaining = Math.max(0, FEEDBACK_LIMIT - usedCount);
  const isDepleted = isStudent && remaining === 0;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!studentProfile && !adminProfile) {
      setStatus({
        message:
          'Please sign in as a registered student or administrator before sending feedback.',
        type: 'error',
      });
      openAccessGate('login');
      return;
    }

    if (isDepleted) {
      setStatus({
        message: 'You have reached the 5-feedback limit for this student account.',
        type: 'error',
      });
      return;
    }

    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (!cleanSubject || !cleanMessage) {
      setStatus({ message: 'Please enter both a subject and message.', type: 'error' });
      return;
    }

    setSubmitting(true);
    setStatus({ message: 'Sending your feedback...', type: '' });

    try {
      const nowIso = new Date().toISOString();

      if (adminProfile) {
        await addDoc(collection(db, 'complaints'), {
          student_uid: adminProfile.uid,
          student_id: 'ADMIN',
          name: `${adminProfile.username} (SSLG Admin)`,
          email: adminProfile.email,
          subject: cleanSubject,
          message: cleanMessage,
          status: 'new',
          created_at: nowIso,
        });
      } else {
        const studentRef = doc(db, 'students', studentProfile.uid);
        const complaintRef = doc(collection(db, 'complaints'));

        await runTransaction(db, async (tx) => {
          const studentSnap = await tx.get(studentRef);
          if (!studentSnap.exists()) {
            throw new Error('Student profile could not be verified.');
          }
          const currentCount = Number(studentSnap.data().feedback_count) || 0;
          if (currentCount >= FEEDBACK_LIMIT) {
            throw new Error(
              'You have reached the 5-feedback limit for this student account.'
            );
          }

          tx.set(complaintRef, {
            student_uid: studentProfile.uid,
            student_id: studentProfile.student_id,
            name: studentProfile.full_name,
            email: studentProfile.email,
            subject: cleanSubject,
            message: cleanMessage,
            status: 'new',
            created_at: nowIso,
          });

          tx.update(studentRef, {
            feedback_count: currentCount + 1,
            updated_at: nowIso,
          });
        });
      }

      setSubject('');
      setMessage('');
      setStatus({
        message: 'Your feedback has been submitted. Thank you for helping improve INHS!',
        type: 'success',
      });
    } catch (err) {
      setStatus({
        message: err?.message || 'We could not submit your feedback. Please try again.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="feedback-page">
      <section className="feedback" id="feedback">
        <div className="section-header">
          <span className="section-tag">Students &amp; administrators</span>
          <h2>Submit Complaints / Suggestions</h2>
          <p>
            Share a concern or idea with the SSLG. Your feedback helps us improve the
            student experience at INHS. Student accounts may submit up to five feedback
            messages permanently; administrators are exempt.
          </p>
        </div>

        <div className="feedback-layout">
          <div className="feedback-intro">
            <span className="feedback-icon" aria-hidden="true">
              <i className="fa-solid fa-comments"></i>
            </span>
            <h3>Help us make a difference</h3>
            <p>
              Tell us what is working, what needs attention, or what you would like to
              see next. We read every submission.
            </p>
            <ul className="feedback-points">
              <li>
                <i className="fa-solid fa-check" aria-hidden="true"></i>
                <span>Be specific and respectful.</span>
              </li>
              <li>
                <i className="fa-solid fa-check" aria-hidden="true"></i>
                <span>
                  Your student account or administrator session identifies your
                  submission.
                </span>
              </li>
              <li>
                <i className="fa-solid fa-check" aria-hidden="true"></i>
                <span>Suggestions and concerns are welcome.</span>
              </li>
            </ul>
          </div>

          <form className="feedback-form" id="feedbackForm" onSubmit={handleSubmit}>
            <label htmlFor="feedbackSubject">
              Subject
              <input
                id="feedbackSubject"
                name="subject"
                type="text"
                placeholder="What is your feedback about?"
                maxLength={180}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={submitting || isDepleted}
                required
              />
            </label>

            <label htmlFor="feedbackMessage">
              Complaint or suggestion
              <textarea
                id="feedbackMessage"
                name="message"
                rows={7}
                placeholder="Share the details here..."
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting || isDepleted}
                required
              ></textarea>
            </label>

            {isStudent && (
              <p
                className={`feedback-quota${isDepleted ? ' is-depleted' : ''}`}
                id="feedbackQuota"
                role="status"
                aria-live="polite"
              >
                {isDepleted
                  ? `You have used all ${FEEDBACK_LIMIT} feedback submissions allowed for this student account.`
                  : `${remaining} of ${FEEDBACK_LIMIT} feedback submissions remaining for this student account.`}
              </p>
            )}

            <div className="feedback-form-footer">
              <p
                className={`feedback-status${status.type ? ` is-${status.type}` : ''}`}
                id="feedbackStatus"
                role="status"
                aria-live="polite"
              >
                {status.message}
              </p>

              <button
                className="feedback-submit"
                type="submit"
                disabled={submitting || isDepleted}
              >
                <i className="fa-solid fa-paper-plane" aria-hidden="true"></i>
                <span>{submitting ? 'Sending...' : 'Send feedback'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
