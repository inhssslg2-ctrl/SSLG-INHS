import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ADMIN_ROLES, GRADE_LEVELS, INHS_PROGRAMS } from '../data/seedData';
import PasswordInput from '../components/PasswordInput';
import { OFFICER_POSITION_PRESETS, getOfficerTier } from '../utils/officers';

const MAX_PROFILE_IMAGE_CHARS = 750000;

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const attempts = [
          { maxDimension: 720, quality: 0.82 },
          { maxDimension: 720, quality: 0.65 },
          { maxDimension: 512, quality: 0.65 },
          { maxDimension: 512, quality: 0.5 },
          { maxDimension: 360, quality: 0.5 },
          { maxDimension: 360, quality: 0.38 },
        ];

        for (const { maxDimension, quality } of attempts) {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * maxDimension) / width));
              width = maxDimension;
            } else {
              width = Math.max(1, Math.round((width * maxDimension) / height));
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Your browser could not process the selected image.'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/webp', quality);
          if (dataUrl.length < MAX_PROFILE_IMAGE_CHARS) {
            resolve(dataUrl);
            return;
          }
        }

        reject(
          new Error(
            'Selected image is too large even after compression. Please choose a smaller image.'
          )
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatShortDate(val) {
  if (!val) return '';
  const date =
    typeof val?.toDate === 'function'
      ? val.toDate()
      : new Date(String(val).replace(' ', 'T'));
  return Number.isNaN(date.getTime())
    ? String(val)
    : date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
}

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const {
    adminProfile,
    authLoading,
    logout,
    createOfficerAdminAccount,
  } = useAuth();

  const [activeTab, setActiveTab] = useState('announcements');
  const [banner, setBanner] = useState({ message: '', isError: false });

  // Firestore collections state
  const [announcements, setAnnouncements] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [resolutions, setResolutions] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [students, setStudents] = useState([]);

  // Announcement form state
  const [annId, setAnnId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPublishedAt, setAnnPublishedAt] = useState('');
  const [annTag, setAnnTag] = useState('general');

  // Officer profile form state
  const [profId, setProfId] = useState('');
  const [profName, setProfName] = useState('');
  const [profPosition, setProfPosition] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profImagePath, setProfImagePath] = useState('');
  const [profDisplayOrder, setProfDisplayOrder] = useState(0);
  const [profileSearch, setProfileSearch] = useState('');
  const profFileRef = useRef(null);

  // Resolution form state
  const [resId, setResId] = useState('');
  const [resNumber, setResNumber] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resDescription, setResDescription] = useState('');
  const [resPassedAt, setResPassedAt] = useState('');

  // Admin form state (President only)
  const [admEditId, setAdmEditId] = useState('');
  const [admUsername, setAdmUsername] = useState('');
  const [admRole, setAdmRole] = useState('vice_president');
  const [admPassword, setAdmPassword] = useState('');

  // Student filters & selection
  const [studentSearch, setStudentSearch] = useState('');
  const [studentProgramFilter, setStudentProgramFilter] = useState('');
  const [studentGradeFilter, setStudentGradeFilter] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);

  useEffect(() => {
    document.body.classList.add('admin-page');
    return () => {
      document.body.classList.remove('admin-page');
    };
  }, []);

  useEffect(() => {
    if (!adminProfile) return undefined;

    const handleSnapshotError = (label) => (err) => {
      setBanner({
        message: err?.message || `Unable to sync ${label}. Please refresh or check permissions.`,
        isError: true,
      });
    };

    const unsubs = [
      onSnapshot(
        query(collection(db, 'announcements'), orderBy('created_at', 'desc')),
        (snap) => setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('announcements')
      ),
      onSnapshot(
        query(collection(db, 'profiles'), orderBy('display_order', 'asc')),
        (snap) => setProfiles(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('officer profiles')
      ),
      onSnapshot(
        query(collection(db, 'resolutions'), orderBy('passed_at', 'desc')),
        (snap) => setResolutions(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('resolutions')
      ),
      onSnapshot(
        query(collection(db, 'complaints'), orderBy('created_at', 'desc')),
        (snap) => setComplaints(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('complaints')
      ),
      onSnapshot(
        query(collection(db, 'activity_logs'), orderBy('created_at', 'desc')),
        (snap) => setActivityLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('activity logs')
      ),
      onSnapshot(
        query(collection(db, 'students'), orderBy('created_at', 'desc')),
        (snap) => setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('student records')
      ),
      onSnapshot(
        query(collection(db, 'admins'), orderBy('created_at', 'asc')),
        (snap) => setAdmins(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        handleSnapshotError('administrator records')
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [adminProfile]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentProgramFilter && s.special_program !== studentProgramFilter) {
        return false;
      }
      if (studentGradeFilter && s.grade_level !== studentGradeFilter) {
        return false;
      }
      if (q) {
        const matchName = String(s.full_name || '')
          .toLowerCase()
          .includes(q);
        const matchId = String(s.student_id || '')
          .toLowerCase()
          .includes(q);
        return matchName || matchId;
      }
      return true;
    });
  }, [students, studentSearch, studentProgramFilter, studentGradeFilter]);

  const activeSelectedStudentIds = useMemo(
    () =>
      selectedStudentIds.filter((id) =>
        filteredStudents.some((s) => s.id === id)
      ),
    [selectedStudentIds, filteredStudents]
  );

  const filteredProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((item) => {
      const tier = getOfficerTier(item.position || '');
      return (
        String(item.full_name || '').toLowerCase().includes(q) ||
        String(item.position || '').toLowerCase().includes(q) ||
        tier.includes(q)
      );
    });
  }, [profiles, profileSearch]);

  if (authLoading) {
    return (
      <main className="admin-shell">
        <div className="admin-content">
          <p className="admin-welcome">Loading SSLG Admin Dashboard…</p>
        </div>
      </main>
    );
  }

  if (!adminProfile) {
    return <Navigate to="/admin/login" replace />;
  }

  const isPresident = adminProfile.role === 'president';
  const roleLabel =
    ADMIN_ROLES.find((r) => r.value === adminProfile.role)?.label ||
    adminProfile.role;

  const showMessage = (message, isError = false) => {
    setBanner({ message, isError });
  };

  const logActivity = async (action, resource, resourceId = '', details = '') => {
    try {
      await addDoc(collection(db, 'activity_logs'), {
        admin_uid: adminProfile.uid,
        admin_username: adminProfile.username,
        action,
        resource,
        resource_id: String(resourceId || ''),
        details: String(details || '').slice(0, 500),
        created_at: new Date().toISOString(),
      });
    } catch {
      // non-fatal
    }
  };

  const handleSignOut = async (e) => {
    e.preventDefault();
    if (!window.confirm('Do you want to sign out?')) return;
    await logout();
    navigate('/');
  };

  // --- Announcements CRUD ---
  const resetAnnouncementForm = () => {
    setAnnId('');
    setAnnTitle('');
    setAnnContent('');
    setAnnPublishedAt('');
    setAnnTag('general');
  };

  const handleAnnouncementSubmit = async (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const publishedValue = annPublishedAt || nowIso.slice(0, 16);

    try {
      if (annId) {
        await updateDoc(doc(db, 'announcements', annId), {
          title: annTitle.trim(),
          content: annContent.trim(),
          published_at: publishedValue,
          tag: annTag,
          updated_at: nowIso,
        });
        await logActivity('updated', 'announcement', annId, annTitle.trim());
        showMessage('Announcement updated successfully.');
      } else {
        const ref = await addDoc(collection(db, 'announcements'), {
          title: annTitle.trim(),
          content: annContent.trim(),
          published_at: publishedValue,
          tag: annTag,
          created_at: nowIso,
          updated_at: nowIso,
        });
        await logActivity('created', 'announcement', ref.id, annTitle.trim());
        showMessage('Announcement added successfully.');
      }
      resetAnnouncementForm();
    } catch (err) {
      showMessage(err?.message || 'Failed to save announcement.', true);
    }
  };

  // --- Officer Profiles CRUD ---
  const resetProfileForm = () => {
    setProfId('');
    setProfName('');
    setProfPosition('');
    setProfBio('');
    setProfImagePath('');
    setProfDisplayOrder(0);
    if (profFileRef.current) {
      profFileRef.current.value = '';
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    let finalImagePath = profImagePath;

    try {
      const file = profFileRef.current?.files?.[0];
      if (file) {
        finalImagePath = await compressImageToDataUrl(file);
      }

      if (profId) {
        await updateDoc(doc(db, 'profiles', profId), {
          full_name: profName.trim(),
          position: profPosition.trim(),
          bio: profBio.trim(),
          image_path: finalImagePath || '/assets/logos/sslg-logo.png',
          display_order: Number(profDisplayOrder) || 0,
          updated_at: nowIso,
        });
        await logActivity('updated', 'officer profile', profId, profName.trim());
        showMessage('Officer profile updated successfully.');
      } else {
        const ref = await addDoc(collection(db, 'profiles'), {
          full_name: profName.trim(),
          position: profPosition.trim(),
          bio: profBio.trim(),
          image_path: finalImagePath || '/assets/logos/sslg-logo.png',
          display_order: Number(profDisplayOrder) || 0,
          created_at: nowIso,
          updated_at: nowIso,
        });
        await logActivity('created', 'officer profile', ref.id, profName.trim());
        showMessage('Officer profile added successfully.');
      }
      resetProfileForm();
    } catch (err) {
      showMessage(err?.message || 'Failed to save officer profile.', true);
    }
  };

  // --- Resolutions CRUD ---
  const resetResolutionForm = () => {
    setResId('');
    setResNumber('');
    setResTitle('');
    setResDescription('');
    setResPassedAt('');
  };

  const handleResolutionSubmit = async (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    try {
      if (resId) {
        await updateDoc(doc(db, 'resolutions', resId), {
          resolution_number: resNumber.trim(),
          title: resTitle.trim(),
          description: resDescription.trim(),
          passed_at: resPassedAt,
          updated_at: nowIso,
        });
        await logActivity('updated', 'resolution', resId, resNumber.trim());
        showMessage('Resolution updated successfully.');
      } else {
        const ref = await addDoc(collection(db, 'resolutions'), {
          resolution_number: resNumber.trim(),
          title: resTitle.trim(),
          description: resDescription.trim(),
          passed_at: resPassedAt,
          created_at: nowIso,
          updated_at: nowIso,
        });
        await logActivity('created', 'resolution', ref.id, resNumber.trim());
        showMessage('Resolution added successfully.');
      }
      resetResolutionForm();
    } catch (err) {
      showMessage(err?.message || 'Failed to save resolution.', true);
    }
  };

  // --- Administrators CRUD (President only) ---
  const resetAdminForm = () => {
    setAdmEditId('');
    setAdmUsername('');
    setAdmRole('vice_president');
    setAdmPassword('');
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    try {
      if (admEditId) {
        await updateDoc(doc(db, 'admins', admEditId), {
          username: admUsername.trim(),
          role: admRole,
          updated_at: new Date().toISOString(),
        });
        await logActivity('updated', 'admin', admEditId, `${admUsername} (${admRole})`);
        showMessage('Administrator role updated.');
      } else {
        const newUid = await createOfficerAdminAccount({
          username: admUsername.trim(),
          role: admRole,
          password: admPassword,
        });
        await logActivity('created', 'admin', newUid, `${admUsername} (${admRole})`);
        showMessage('Administrator account created.');
      }
      resetAdminForm();
    } catch (err) {
      showMessage(err?.message || 'Failed to save administrator.', true);
    }
  };

  // --- Delete helper ---
  const handleDeleteRecord = async (collectionName, id, label = '') => {
    if (!window.confirm('Delete this record?')) return;
    try {
      if (collectionName === 'students') {
        const student = students.find((s) => s.id === id);
        const batch = writeBatch(db);
        batch.delete(doc(db, 'students', id));
        if (student?.student_id) {
          batch.delete(doc(db, 'student_id_lookup', student.student_id));
        }
        await batch.commit();
      } else {
        await deleteDoc(doc(db, collectionName, id));
      }
      await logActivity('deleted', collectionName, id, label);
      showMessage('Record deleted.');
    } catch (err) {
      showMessage(err?.message || 'Could not delete record.', true);
    }
  };

  const handleCycleComplaintStatus = async (item) => {
    const order = ['new', 'in_progress', 'resolved'];
    const nextStatus = order[(order.indexOf(item.status) + 1) % order.length];
    try {
      await updateDoc(doc(db, 'complaints', item.id), {
        status: nextStatus,
        updated_at: new Date().toISOString(),
      });
      await logActivity(
        'status_changed',
        'complaint',
        item.id,
        `${item.subject} -> ${nextStatus}`
      );
      showMessage(`Complaint marked as ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      showMessage(err?.message || 'Could not update status.', true);
    }
  };

  const handleToggleStudentSelect = (id) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    activeSelectedStudentIds.length === filteredStudents.length;

  const handleSelectAllStudents = (checked) => {
    setSelectedStudentIds(checked ? filteredStudents.map((s) => s.id) : []);
  };

  const handleDeleteSelectedStudents = async () => {
    if (activeSelectedStudentIds.length === 0) {
      showMessage('Select at least one student to delete.', true);
      return;
    }
    if (
      !window.confirm(
        `Delete ${activeSelectedStudentIds.length} selected student account(s)?`
      )
    ) {
      return;
    }
    try {
      const batch = writeBatch(db);
      activeSelectedStudentIds.forEach((uid) => {
        const student = students.find((s) => s.id === uid);
        batch.delete(doc(db, 'students', uid));
        if (student?.student_id) {
          batch.delete(doc(db, 'student_id_lookup', student.student_id));
        }
      });
      await batch.commit();
      await logActivity(
        'deleted',
        'students',
        '',
        `Deleted ${activeSelectedStudentIds.length} student account(s)`
      );
      setSelectedStudentIds([]);
      showMessage('Selected student account(s) deleted.');
    } catch (err) {
      showMessage(err?.message || 'Failed to delete selected students.', true);
    }
  };

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div className="admin-brand">
          <div
            className="admin-logos"
            aria-label="Iloilo National High School and SSLG logos"
          >
            <img
              src="/assets/logos/inhs-logo.png"
              alt="Iloilo National High School logo"
              width={48}
              height={48}
              loading="eager"
              decoding="sync"
            />
            <img
              src="/assets/logos/sslg-logo.png"
              alt="SSLG logo"
              width={48}
              height={48}
              loading="eager"
              decoding="sync"
            />
          </div>
          <h1>SSLG Admin Dashboard</h1>
        </div>

        <nav className="admin-header-actions">
          <Link to="/">View Website</Link>
          <a href="#logout" id="adminLogoutLink" onClick={handleSignOut}>
            Sign out
          </a>
          <button
            id="themeToggle"
            type="button"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title="Switch theme"
            onClick={toggleTheme}
          >
            <i
              className={isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon'}
              aria-hidden="true"
            ></i>
          </button>
        </nav>
      </header>

      <div className="admin-content">
        <p className="admin-welcome">
          Welcome, {adminProfile.username}. Top 7 role: {roleLabel}.
        </p>

        <p
          id="adminMessage"
          className={`admin-message${banner.isError ? ' is-error' : ''}`}
          role="status"
        >
          {banner.message}
        </p>

        <div className="admin-tabs" role="tablist" aria-label="Dashboard sections">
          <button
            className={`admin-tab${activeTab === 'announcements' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'announcements'}
            onClick={() => setActiveTab('announcements')}
          >
            Announcements
          </button>
          <button
            className={`admin-tab${activeTab === 'profiles' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'profiles'}
            onClick={() => setActiveTab('profiles')}
          >
            Officers
          </button>
          <button
            className={`admin-tab${activeTab === 'resolutions' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'resolutions'}
            onClick={() => setActiveTab('resolutions')}
          >
            Resolutions
          </button>
          {isPresident && (
            <button
              className={`admin-tab${activeTab === 'admins' ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={activeTab === 'admins'}
              onClick={() => setActiveTab('admins')}
            >
              Administrators
            </button>
          )}
          <button
            className={`admin-tab${activeTab === 'complaints' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'complaints'}
            onClick={() => setActiveTab('complaints')}
          >
            Complaints
          </button>
          <button
            className={`admin-tab${activeTab === 'activity' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'activity'}
            onClick={() => setActiveTab('activity')}
          >
            Activity Logs
          </button>
          <button
            className={`admin-tab${activeTab === 'students' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'students'}
            onClick={() => setActiveTab('students')}
          >
            INHS Students
          </button>
        </div>

        <section className="admin-section admin-grid">
          {/* ANNOUNCEMENTS PANEL */}
          {activeTab === 'announcements' && (
            <article className="admin-panel" role="tabpanel">
              <h2>Announcements</h2>
              <form className="admin-form" onSubmit={handleAnnouncementSubmit}>
                <label>
                  Title
                  <input
                    name="title"
                    maxLength={180}
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Category
                  <select
                    name="tag"
                    value={annTag}
                    onChange={(e) => setAnnTag(e.target.value)}
                  >
                    <option value="general">General Announcement</option>
                    <option value="reminder">Reminder</option>
                    <option value="urgent">Urgent Advisory</option>
                  </select>
                </label>

                <label>
                  Content
                  <textarea
                    name="content"
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    required
                  ></textarea>
                </label>

                <label>
                  Publish date
                  <input
                    type="datetime-local"
                    name="published_at"
                    value={annPublishedAt}
                    onChange={(e) => setAnnPublishedAt(e.target.value)}
                  />
                </label>

                <div className="admin-form-actions">
                  <button className="admin-button" type="submit">
                    {annId ? 'Update record' : 'Add record'}
                  </button>
                  {annId && (
                    <button
                      className="admin-button admin-button-secondary"
                      type="button"
                      onClick={resetAnnouncementForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <ul className="admin-record-list">
                {announcements.length === 0 ? (
                  <li className="admin-empty">No records yet.</li>
                ) : (
                  announcements.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title}</strong>
                      <span>{formatShortDate(item.published_at)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAnnId(item.id);
                          setAnnTitle(item.title || '');
                          setAnnContent(item.content || '');
                          setAnnTag(item.tag || 'general');
                          setAnnPublishedAt(
                            String(item.published_at || '')
                              .replace(' ', 'T')
                              .slice(0, 16)
                          );
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="admin-btn-danger"
                        type="button"
                        onClick={() =>
                          handleDeleteRecord('announcements', item.id, item.title)
                        }
                      >
                        Delete
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* OFFICER PROFILES PANEL */}
          {activeTab === 'profiles' && (
            <article className="admin-panel" role="tabpanel">
              <h2>Officer Profiles</h2>
              <form className="admin-form" onSubmit={handleProfileSubmit}>
                <label>
                  Full name
                  <input
                    name="full_name"
                    maxLength={150}
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Position
                  <input
                    name="position"
                    maxLength={100}
                    placeholder="e.g. Grade 7 Representative or SSLG Adviser"
                    value={profPosition}
                    onChange={(e) => setProfPosition(e.target.value)}
                    required
                  />
                </label>

                <div className="admin-position-presets" aria-label="Quick position presets">
                  <span className="admin-field-hint">
                    Quick position presets (auto-groups on the Officers page):
                  </span>
                  {OFFICER_POSITION_PRESETS.map((group) => (
                    <div className="admin-preset-group" key={group.group}>
                      <span className="admin-preset-label">{group.group}</span>
                      <div className="admin-preset-chips">
                        {group.items.map((preset) => {
                          const isSelected =
                            profPosition.trim().toLowerCase() ===
                            preset.label.toLowerCase();
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              className={`admin-preset-chip${isSelected ? ' is-active' : ''}`}
                              onClick={() => {
                                setProfPosition(preset.label);
                                if (!profId) {
                                  setProfDisplayOrder(preset.order);
                                }
                              }}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <label>
                  Bio
                  <textarea
                    name="bio"
                    value={profBio}
                    onChange={(e) => setProfBio(e.target.value)}
                  ></textarea>
                </label>

                <label>
                  Officer photo
                  <span className="admin-field-hint">
                    Photo is optional — officers or representatives without a photo
                    automatically display a clean initials avatar.
                  </span>
                  <input
                    ref={profFileRef}
                    type="file"
                    name="image_file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                  />
                </label>

                <label>
                  Display order
                  <input
                    type="number"
                    name="display_order"
                    value={profDisplayOrder}
                    onChange={(e) => setProfDisplayOrder(e.target.value)}
                  />
                </label>

                <div className="admin-form-actions">
                  <button className="admin-button" type="submit">
                    {profId ? 'Update record' : 'Add record'}
                  </button>
                  {profId && (
                    <button
                      className="admin-button admin-button-secondary"
                      type="button"
                      onClick={resetProfileForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="admin-profile-filter-bar">
                <input
                  type="search"
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder="Filter profiles by name, position, or tier..."
                  aria-label="Filter officer profiles"
                />
                <span className="admin-profile-count">
                  {filteredProfiles.length} of {profiles.length} profiles
                </span>
              </div>

              <ul className="admin-record-list">
                {filteredProfiles.length === 0 ? (
                  <li className="admin-empty">
                    {profiles.length === 0
                      ? 'No records yet.'
                      : 'No profiles match your filter.'}
                  </li>
                ) : (
                  filteredProfiles.map((item) => (
                    <li key={item.id}>
                      <strong>{item.full_name}</strong>
                      <span>{item.position}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setProfId(item.id);
                          setProfName(item.full_name || '');
                          setProfPosition(item.position || '');
                          setProfBio(item.bio || '');
                          setProfImagePath(item.image_path || '');
                          setProfDisplayOrder(item.display_order ?? 0);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="admin-btn-danger"
                        type="button"
                        onClick={() =>
                          handleDeleteRecord('profiles', item.id, item.full_name)
                        }
                      >
                        Delete
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* RESOLUTIONS PANEL */}
          {activeTab === 'resolutions' && (
            <article className="admin-panel" role="tabpanel">
              <h2>Resolutions Passed</h2>
              <form className="admin-form" onSubmit={handleResolutionSubmit}>
                <label>
                  Resolution number
                  <input
                    name="resolution_number"
                    maxLength={50}
                    placeholder="e.g. Resolution No. 2026-004"
                    value={resNumber}
                    onChange={(e) => setResNumber(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Title
                  <input
                    name="title"
                    maxLength={180}
                    value={resTitle}
                    onChange={(e) => setResTitle(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    name="description"
                    value={resDescription}
                    onChange={(e) => setResDescription(e.target.value)}
                    required
                  ></textarea>
                </label>

                <label>
                  Passed date
                  <input
                    type="date"
                    name="passed_at"
                    value={resPassedAt}
                    onChange={(e) => setResPassedAt(e.target.value)}
                    required
                  />
                </label>

                <div className="admin-form-actions">
                  <button className="admin-button" type="submit">
                    {resId ? 'Update record' : 'Add record'}
                  </button>
                  {resId && (
                    <button
                      className="admin-button admin-button-secondary"
                      type="button"
                      onClick={resetResolutionForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <ul className="admin-record-list">
                {resolutions.length === 0 ? (
                  <li className="admin-empty">No records yet.</li>
                ) : (
                  resolutions.map((item) => (
                    <li key={item.id}>
                      <strong>
                        {item.resolution_number}: {item.title}
                      </strong>
                      <span>{item.passed_at}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setResId(item.id);
                          setResNumber(item.resolution_number || '');
                          setResTitle(item.title || '');
                          setResDescription(item.description || '');
                          setResPassedAt(String(item.passed_at || '').slice(0, 10));
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="admin-btn-danger"
                        type="button"
                        onClick={() =>
                          handleDeleteRecord(
                            'resolutions',
                            item.id,
                            item.resolution_number
                          )
                        }
                      >
                        Delete
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* ADMINISTRATORS PANEL (President only) */}
          {isPresident && activeTab === 'admins' && (
            <article className="admin-panel" role="tabpanel">
              <h2>Administrators</h2>
              <form className="admin-form" onSubmit={handleAdminSubmit}>
                <label>
                  Username
                  <input
                    name="username"
                    value={admUsername}
                    onChange={(e) => setAdmUsername(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Role
                  <select
                    name="role"
                    value={admRole}
                    onChange={(e) => setAdmRole(e.target.value)}
                    required
                  >
                    {ADMIN_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>

                {!admEditId && (
                  <label>
                    Password
                    <PasswordInput
                      name="password"
                      minLength={8}
                      placeholder="At least 8 characters"
                      value={admPassword}
                      onChange={(e) => setAdmPassword(e.target.value)}
                      required
                    />
                  </label>
                )}

                <div className="admin-form-actions">
                  <button className="admin-button" type="submit">
                    {admEditId ? 'Update role' : 'Add record'}
                  </button>
                  {admEditId && (
                    <button
                      className="admin-button admin-button-secondary"
                      type="button"
                      onClick={resetAdminForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <ul className="admin-record-list">
                {admins.length === 0 ? (
                  <li className="admin-empty">No records yet.</li>
                ) : (
                  admins.map((item) => (
                    <li key={item.id}>
                      <strong>{item.username}</strong>
                      <span>
                        {ADMIN_ROLES.find((r) => r.value === item.role)?.label ||
                          item.role}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAdmEditId(item.id);
                          setAdmUsername(item.username);
                          setAdmRole(item.role);
                        }}
                      >
                        Edit role
                      </button>
                      {item.id !== adminProfile.uid && (
                        <button
                          className="admin-btn-danger"
                          type="button"
                          onClick={() =>
                            handleDeleteRecord('admins', item.id, item.username)
                          }
                        >
                          Delete
                        </button>
                      )}
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* COMPLAINTS PANEL */}
          {activeTab === 'complaints' && (
            <article className="admin-panel admin-panel-wide" role="tabpanel">
              <h2>Complaints &amp; Suggestions</h2>

              <div className="admin-feedback-summary">
                <div className="admin-feedback-summary-header">
                  <div>
                    <h3>Student Feedback Quota Overview</h3>
                    <p>
                      Each registered INHS student account has a permanent allowance of 5
                      feedback submissions.
                    </p>
                  </div>
                  <span className="admin-feedback-limit">Max 5 per student</span>
                </div>

                <ul className="admin-feedback-quota-list" id="feedbackQuotaList">
                  {students.length === 0 ? (
                    <li className="admin-feedback-empty">
                      No registered student accounts yet.
                    </li>
                  ) : (
                    students.map((st) => {
                      const used = Math.max(0, Number(st.feedback_count) || 0);
                      const remaining = Math.max(0, 5 - used);
                      return (
                        <li
                          key={st.id}
                          className={`admin-feedback-quota-card${
                            remaining === 0 ? ' is-depleted' : ''
                          }`}
                        >
                          <div className="admin-feedback-student">
                            <strong>{st.full_name}</strong>
                            <span>Student ID: {st.student_id}</span>
                          </div>
                          <div className="admin-feedback-count">
                            <strong>{remaining}</strong>
                            <span>remaining</span>
                            <small>{used} / 5 used</small>
                          </div>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>

              <h3 className="admin-panel-subtitle">Recent submissions</h3>
              <ul className="admin-record-list" id="complaintList">
                {complaints.length === 0 ? (
                  <li className="admin-empty">No records yet.</li>
                ) : (
                  complaints.map((item) => (
                    <li key={item.id}>
                      <strong>{item.subject}</strong>
                      <span>
                        {item.name} ({item.student_id}) ·{' '}
                        {String(item.status || 'new').replace('_', ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCycleComplaintStatus(item)}
                      >
                        Next status
                      </button>
                      <button
                        className="admin-btn-danger"
                        type="button"
                        onClick={() =>
                          handleDeleteRecord('complaints', item.id, item.subject)
                        }
                      >
                        Delete
                      </button>
                      <p>{item.message}</p>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* ACTIVITY LOGS PANEL */}
          {activeTab === 'activity' && (
            <article className="admin-panel admin-panel-wide" role="tabpanel">
              <h2>Activity Logs</h2>
              <ul className="admin-record-list" id="activityLogList">
                {activityLogs.length === 0 ? (
                  <li className="admin-empty">No activity logs yet.</li>
                ) : (
                  activityLogs.map((log) => (
                    <li key={log.id}>
                      <strong>{log.admin_username}</strong>
                      <span>{formatShortDate(log.created_at)}</span>
                      <p>
                        {log.action} {log.resource}
                        {log.details ? ` — ${log.details}` : ''}
                      </p>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}

          {/* INHS STUDENTS PANEL */}
          {activeTab === 'students' && (
            <article className="admin-panel admin-panel-wide" role="tabpanel">
              <div className="admin-panel-header-row">
                <h2>INHS Students</h2>
                <button
                  type="button"
                  className="admin-button admin-button-danger"
                  id="deleteSelectedStudentsBtn"
                  onClick={handleDeleteSelectedStudents}
                >
                  Delete selected
                </button>
              </div>

              <div className="admin-student-toolbar">
                <label>
                  <span>Search student name</span>
                  <input
                    type="search"
                    id="studentSearchInput"
                    placeholder="Search by name or ID"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                </label>

                <label>
                  <span>INHS Programs</span>
                  <select
                    id="studentProgramFilter"
                    value={studentProgramFilter}
                    onChange={(e) => setStudentProgramFilter(e.target.value)}
                  >
                    <option value="">All programs</option>
                    {INHS_PROGRAMS.map((prog) => (
                      <option key={prog} value={prog}>
                        {prog}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Grade level</span>
                  <select
                    id="studentGradeFilter"
                    value={studentGradeFilter}
                    onChange={(e) => setStudentGradeFilter(e.target.value)}
                  >
                    <option value="">All grade levels</option>
                    {GRADE_LEVELS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.value}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="admin-student-actions">
                <label className="admin-select-all">
                  <input
                    type="checkbox"
                    id="selectAllStudents"
                    checked={allFilteredSelected}
                    onChange={(e) => handleSelectAllStudents(e.target.checked)}
                  />
                  <span>Select all</span>
                </label>
                <span id="studentSelectionSummary">
                  {activeSelectedStudentIds.length} selected
                </span>
              </div>

              <ul
                className="admin-record-list admin-student-list"
                id="studentList"
              >
                {filteredStudents.length === 0 ? (
                  <li className="admin-empty">No student accounts found.</li>
                ) : (
                  filteredStudents.map((st) => (
                    <li className="admin-student-item" key={st.id}>
                      <label className="admin-student-select">
                        <input
                          type="checkbox"
                          className="student-select-checkbox"
                          checked={activeSelectedStudentIds.includes(st.id)}
                          onChange={() => handleToggleStudentSelect(st.id)}
                        />
                      </label>
                      <div className="admin-student-meta">
                        <strong>{st.full_name}</strong>
                        <span>
                          {st.student_id} · {st.email}
                        </span>
                        <small>
                          {st.special_program || '—'} · {st.grade_level || '—'}
                        </small>
                      </div>
                      <div className="admin-student-actions-inline">
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteRecord('students', st.id, st.full_name)
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </article>
          )}
        </section>
      </div>
    </main>
  );
}
