/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, getSecondaryAuth } from '../firebase';
import {
  ADMIN_ROLES,
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_OFFICERS,
  DEFAULT_RESOLUTIONS,
} from '../data/seedData';

const ALLOWED_ADMIN_ROLES = ADMIN_ROLES.map((r) => r.value);

export const SCHOOL_EMAIL_DOMAIN = 'iloilonhs.edu.ph';
export const SCHOOL_EMAIL_SUFFIX = `@${SCHOOL_EMAIL_DOMAIN}`;

export function normalizeStudentId(rawId) {
  const trimmed = String(rawId || '').trim();
  if (!trimmed || trimmed.length > 50 || !/^[A-Za-z0-9-]+$/.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function normalizeStudentIdKey(rawId) {
  const valid = normalizeStudentId(rawId);
  return valid ? valid.toUpperCase() : '';
}

function isValidEmailLocalPart(localPart) {
  return (
    Boolean(localPart) &&
    localPart.length <= 64 &&
    /^[a-z0-9._%+-]+$/.test(localPart) &&
    !localPart.startsWith('.') &&
    !localPart.endsWith('.') &&
    !localPart.includes('..')
  );
}

export function normalizeSchoolEmail(rawInput) {
  const clean = String(rawInput || '').trim().toLowerCase();
  if (!clean) {
    throw new Error('Please enter your INHS school email username.');
  }

  let localPart = clean;
  if (clean.includes('@')) {
    const parts = clean.split('@');
    if (parts.length !== 2 || parts[1] !== SCHOOL_EMAIL_DOMAIN) {
      throw new Error(`Only ${SCHOOL_EMAIL_SUFFIX} school emails are allowed.`);
    }
    localPart = parts[0];
  }

  if (!isValidEmailLocalPart(localPart)) {
    throw new Error(`Please enter a valid ${SCHOOL_EMAIL_SUFFIX} school email address.`);
  }

  const normalized = `${localPart}${SCHOOL_EMAIL_SUFFIX}`;
  if (normalized.length > 180) {
    throw new Error(`Please enter a valid ${SCHOOL_EMAIL_SUFFIX} school email address.`);
  }
  return normalized;
}

function mapAuthError(err, defaultMessage, { context = 'generic' } = {}) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      if (context === 'admin') return 'Invalid credentials.';
      if (context === 'password-change') return 'Your current password is incorrect.';
      return 'Invalid Student ID/email or password.';
    case 'auth/email-already-in-use':
      return context === 'admin'
        ? 'That administrator username is already in use.'
        : 'That school email is already registered.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters long.';
    case 'auth/invalid-email':
      return `Please enter a valid ${SCHOOL_EMAIL_SUFFIX} school email address.`;
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact the INHS SSLG.';
    case 'auth/requires-recent-login':
      return 'Please sign in again to complete this action.';
    default:
      return err?.message || defaultMessage;
  }
}

async function resolveStudentLoginEmail(studentIdOrEmail) {
  const cleanInput = String(studentIdOrEmail || '').trim();
  if (!cleanInput) return null;

  if (cleanInput.includes('@')) {
    return cleanInput.toLowerCase();
  }

  const normalizedKey = normalizeStudentIdKey(cleanInput);
  if (normalizedKey) {
    const normalizedSnap = await getDoc(doc(db, 'student_id_lookup', normalizedKey));
    if (normalizedSnap.exists()) {
      return normalizedSnap.data().email || null;
    }
  }

  if (cleanInput !== normalizedKey && !cleanInput.includes('/')) {
    const legacySnap = await getDoc(doc(db, 'student_id_lookup', cleanInput));
    if (legacySnap.exists()) {
      return legacySnap.data().email || null;
    }
  }

  return null;
}

export function usernameToAdminEmail(usernameOrEmail) {
  const trimmed = String(usernameOrEmail || '').trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const clean = trimmed.toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean || 'admin'}@admin.inhs-sslg.local`;
}

function safeGetSessionItem(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [adminProfile, setAdminProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Access Gate & Toast UI state
  const [gateOpen, setGateOpen] = useState(false);
  const [gateView, setGateView] = useState('welcome'); // 'welcome' | 'login' | 'register'
  const [gateDismissible, setGateDismissible] = useState(false);
  const [toast, setToast] = useState({ visible: false, title: '', message: '' });
  const toastTimerRef = useRef(null);
  const initialGateCheckedRef = useRef(false);
  const suppressAutoListenerRef = useRef(false);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((title, message) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ visible: true, title, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 4200);
  }, []);

  const dismissGate = useCallback(
    (
      toastTitle = 'Guest access enabled',
      toastMessage = 'You’re browsing the public INHS SSLG website.'
    ) => {
      setGateOpen(false);
      setGateDismissible(false);
      document.body.classList.remove('entry-gate-open', 'access-session-pending');
      safeSetStorage(sessionStorage, 'sslg_gate_dismissed', '1');
      if (toastTitle) {
        showToast(toastTitle, toastMessage);
      }
    },
    [showToast]
  );

  const openAccessGate = useCallback((view = 'welcome', options = {}) => {
    setGateView(view);
    setGateDismissible(options.dismissible ?? true);
    setGateOpen(true);
    document.body.classList.add('entry-gate-open');
  }, []);

  useEffect(() => {
    let unsubAdmin = null;
    let unsubStudent = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }
      if (unsubStudent) {
        unsubStudent();
        unsubStudent = null;
      }

      if (suppressAutoListenerRef.current) {
        return;
      }

      setFirebaseUser(user);

      if (!user) {
        setAdminProfile(null);
        setStudentProfile(null);
        setAuthLoading(false);

        if (!initialGateCheckedRef.current) {
          initialGateCheckedRef.current = true;
          const alreadyDismissed =
            safeGetSessionItem('sslg_gate_dismissed') === '1';
          const isStandaloneAuthRoute =
            window.location.pathname.startsWith('/admin') ||
            window.location.pathname.startsWith('/auth/');
          if (!alreadyDismissed && !isStandaloneAuthRoute) {
            setGateDismissible(false);
            setGateView('welcome');
            setGateOpen(true);
            document.body.classList.add('entry-gate-open');
          }
        }
        return;
      }

      // Subscribe to admin & student profile documents for this UID
      let adminLoaded = false;
      let studentLoaded = false;
      let latestAdmin = null;
      let latestStudent = null;

      const finishInitialLoad = () => {
        if (!adminLoaded || !studentLoaded) return;

        // Require verified email for restored student sessions; admins use internal local emails.
        if (!latestAdmin && latestStudent && !user.emailVerified) {
          latestStudent = null;
          setStudentProfile(null);
          setFirebaseUser(null);
          signOut(auth).catch(() => {});
          setAuthLoading(false);

          if (!initialGateCheckedRef.current) {
            initialGateCheckedRef.current = true;
            const alreadyDismissed =
              safeGetSessionItem('sslg_gate_dismissed') === '1';
            const isStandaloneAuthRoute =
              window.location.pathname.startsWith('/admin') ||
              window.location.pathname.startsWith('/auth/');
            if (!alreadyDismissed && !isStandaloneAuthRoute) {
              setGateDismissible(false);
              setGateView('welcome');
              setGateOpen(true);
              document.body.classList.add('entry-gate-open');
            }
          }
          return;
        }

        setAuthLoading(false);

        if (!initialGateCheckedRef.current) {
          initialGateCheckedRef.current = true;
          const alreadyDismissed =
            safeGetSessionItem('sslg_gate_dismissed') === '1';
          const isStandaloneAuthRoute =
            window.location.pathname.startsWith('/admin') ||
            window.location.pathname.startsWith('/auth/');

          if (latestAdmin) {
            safeSetStorage(localStorage, 'sslg_admin_logged_in', '1');
            if (!alreadyDismissed && !isStandaloneAuthRoute) {
              dismissGate(
                'Admin session restored',
                `Welcome back, ${latestAdmin.username || 'administrator'}.`
              );
            }
          } else if (latestStudent) {
            if (!alreadyDismissed && !isStandaloneAuthRoute) {
              dismissGate(
                'Student session restored',
                `Welcome back, ${latestStudent.full_name || 'student'}.`
              );
            }
          } else if (!alreadyDismissed && !isStandaloneAuthRoute) {
            setGateDismissible(false);
            setGateView('welcome');
            setGateOpen(true);
            document.body.classList.add('entry-gate-open');
          }
        }
      };

      unsubAdmin = onSnapshot(
        doc(db, 'admins', user.uid),
        (snap) => {
          latestAdmin = snap.exists() ? { id: snap.id, ...snap.data() } : null;
          setAdminProfile(latestAdmin);
          adminLoaded = true;
          finishInitialLoad();
        },
        () => {
          latestAdmin = null;
          setAdminProfile(null);
          adminLoaded = true;
          finishInitialLoad();
        }
      );

      unsubStudent = onSnapshot(
        doc(db, 'students', user.uid),
        (snap) => {
          const nextStudent = snap.exists() ? { id: snap.id, ...snap.data() } : null;
          if (adminLoaded && !latestAdmin && nextStudent && !user.emailVerified) {
            latestStudent = null;
            setStudentProfile(null);
            studentLoaded = true;
            finishInitialLoad();
            return;
          }
          latestStudent = nextStudent;
          setStudentProfile(latestStudent);
          studentLoaded = true;
          finishInitialLoad();
        },
        () => {
          latestStudent = null;
          setStudentProfile(null);
          studentLoaded = true;
          finishInitialLoad();
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubAdmin) unsubAdmin();
      if (unsubStudent) unsubStudent();
    };
  }, [dismissGate]);

  useEffect(() => {
    document.body.classList.toggle('entry-gate-open', gateOpen);
  }, [gateOpen]);

  const registerStudent = async ({
    name,
    studentId,
    email,
    specialProgram,
    gradeLevel,
    password,
  }) => {
    const cleanName = String(name || '').trim();
    const rawId = String(studentId || '').trim();
    const validId = normalizeStudentId(rawId);

    if (!cleanName || !rawId || !String(email || '').trim() || !specialProgram || !gradeLevel) {
      throw new Error('Please complete all required student registration fields.');
    }

    if (!validId) {
      throw new Error('Student ID may only contain letters, numbers, and hyphens.');
    }

    const lookupKey = normalizeStudentIdKey(validId);
    const cleanEmail = normalizeSchoolEmail(email);

    if (String(password || '').length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const existingNormalized = await getDoc(doc(db, 'student_id_lookup', lookupKey));
    if (existingNormalized.exists()) {
      throw new Error('That Student ID is already registered.');
    }
    if (validId !== lookupKey) {
      const existingLegacy = await getDoc(doc(db, 'student_id_lookup', validId));
      if (existingLegacy.exists()) {
        throw new Error('That Student ID is already registered.');
      }
    }

    suppressAutoListenerRef.current = true;
    let createdUser = null;
    let committedToDb = false;

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      createdUser = cred.user;
      await updateProfile(cred.user, { displayName: cleanName });

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      batch.set(doc(db, 'students', cred.user.uid), {
        uid: cred.user.uid,
        full_name: cleanName,
        student_id: lookupKey,
        email: cleanEmail,
        special_program: specialProgram,
        grade_level: gradeLevel,
        feedback_count: 0,
        created_at: nowIso,
      });
      batch.set(doc(db, 'student_id_lookup', lookupKey), {
        uid: cred.user.uid,
        email: cleanEmail,
        student_id: lookupKey,
      });
      await batch.commit();
      committedToDb = true;

      let verificationEmailSent = true;
      try {
        await sendEmailVerification(cred.user);
      } catch {
        verificationEmailSent = false;
      }

      await signOut(auth);
      return {
        email: cleanEmail,
        studentId: lookupKey,
        verificationEmailSent,
      };
    } catch (err) {
      if (createdUser && !committedToDb) {
        try {
          await createdUser.delete();
        } catch {
          // ignore rollback delete errors; still sign out below
        }
      }
      try {
        await signOut(auth);
      } catch {
        // ignore sign-out errors during rollback
      }
      throw new Error(
        mapAuthError(err, 'Unable to create student account.', { context: 'register' }),
        { cause: err }
      );
    } finally {
      suppressAutoListenerRef.current = false;
      if (!auth.currentUser) {
        setFirebaseUser(null);
        setStudentProfile(null);
      }
    }
  };

  const loginStudent = async (studentIdOrEmail, password) => {
    const cleanInput = String(studentIdOrEmail || '').trim();
    if (!cleanInput || !password) {
      throw new Error('Please enter both your Student ID or school email and password.');
    }

    const targetEmail = await resolveStudentLoginEmail(cleanInput);
    if (!targetEmail) {
      throw new Error('Invalid Student ID/email or password.');
    }

    suppressAutoListenerRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
      const studentSnap = await getDoc(doc(db, 'students', cred.user.uid));
      if (!studentSnap.exists()) {
        await signOut(auth);
        throw new Error('No student record found for this account.');
      }

      if (!cred.user.emailVerified) {
        await signOut(auth);
        const verifyErr = new Error(
          'Please verify your school email address before signing in. Check your inbox (and spam folder) for the verification link.'
        );
        verifyErr.code = 'auth/email-not-verified';
        verifyErr.email = targetEmail;
        throw verifyErr;
      }

      const profileData = { id: studentSnap.id, ...studentSnap.data() };
      suppressAutoListenerRef.current = false;
      setFirebaseUser(cred.user);
      setStudentProfile(profileData);
      return profileData;
    } catch (err) {
      suppressAutoListenerRef.current = false;
      if (!auth.currentUser) {
        setFirebaseUser(null);
        setStudentProfile(null);
      }
      if (err?.code === 'auth/email-not-verified') {
        throw err;
      }
      throw new Error(
        mapAuthError(err, 'Unable to sign in right now.', { context: 'student-login' }),
        { cause: err }
      );
    }
  };

  const resendStudentVerification = async (studentIdOrEmail, password) => {
    const cleanInput = String(studentIdOrEmail || '').trim();
    if (!cleanInput || !password) {
      throw new Error(
        'Please enter your Student ID or school email and password to resend the verification email.'
      );
    }

    const targetEmail = await resolveStudentLoginEmail(cleanInput);
    if (!targetEmail) {
      throw new Error('Invalid Student ID/email or password.');
    }

    suppressAutoListenerRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
      const isAlreadyVerified = Boolean(cred.user.emailVerified);
      if (!isAlreadyVerified) {
        await sendEmailVerification(cred.user);
      }
      await signOut(auth);
      return {
        alreadyVerified: isAlreadyVerified,
        email: targetEmail,
      };
    } catch (err) {
      try {
        await signOut(auth);
      } catch {
        // ignore sign-out errors
      }
      throw new Error(
        mapAuthError(err, 'Unable to resend verification email right now.', {
          context: 'student-login',
        }),
        { cause: err }
      );
    } finally {
      suppressAutoListenerRef.current = false;
      if (!auth.currentUser) {
        setFirebaseUser(null);
        setStudentProfile(null);
      }
    }
  };

  const sendStudentPasswordReset = async (studentIdOrEmail) => {
    const cleanInput = String(studentIdOrEmail || '').trim();
    if (!cleanInput) {
      throw new Error('Please enter your Student ID or school email.');
    }

    let targetEmail;
    if (cleanInput.includes('@')) {
      targetEmail = normalizeSchoolEmail(cleanInput);
    } else {
      const resolved = await resolveStudentLoginEmail(cleanInput);
      targetEmail = resolved || normalizeSchoolEmail(cleanInput);
    }

    try {
      await sendPasswordResetEmail(auth, targetEmail);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        return;
      }
      throw new Error(
        mapAuthError(err, 'Unable to send password reset email right now.'),
        { cause: err }
      );
    }
  };

  const seedInitialWebsiteRecordsIfEmpty = async () => {
    const [annSnap, profSnap, resSnap] = await Promise.all([
      getDocs(query(collection(db, 'announcements'), limit(1))),
      getDocs(query(collection(db, 'profiles'), limit(1))),
      getDocs(query(collection(db, 'resolutions'), limit(1))),
    ]);

    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    let writes = 0;

    if (annSnap.empty) {
      DEFAULT_ANNOUNCEMENTS.forEach((item) => {
        const ref = doc(collection(db, 'announcements'));
        batch.set(ref, {
          title: item.title,
          content: item.content,
          published_at: item.published_at,
          tag: item.tag || 'general',
          created_at: nowIso,
          updated_at: nowIso,
        });
        writes += 1;
      });
    }

    if (profSnap.empty) {
      DEFAULT_OFFICERS.forEach((officer) => {
        const ref = doc(collection(db, 'profiles'));
        batch.set(ref, {
          full_name: officer.full_name,
          position: officer.position,
          bio: officer.bio,
          image_path: officer.image_path,
          display_order: officer.display_order,
          created_at: nowIso,
          updated_at: nowIso,
        });
        writes += 1;
      });
    }

    if (resSnap.empty) {
      DEFAULT_RESOLUTIONS.forEach((res) => {
        const ref = doc(collection(db, 'resolutions'));
        batch.set(ref, {
          resolution_number: res.resolution_number,
          title: res.title,
          description: res.description,
          passed_at: res.passed_at,
          created_at: nowIso,
          updated_at: nowIso,
        });
        writes += 1;
      });
    }

    if (writes > 0) {
      await batch.commit();
    }
  };

  const loginAdmin = async (usernameOrEmail, password) => {
    const rawUsername = String(usernameOrEmail || '').trim();
    if (!rawUsername || !password) {
      throw new Error('Please enter both username and password.');
    }

    const email = usernameToAdminEmail(rawUsername);
    const bootstrapRef = doc(db, 'meta', 'bootstrap');
    const bootstrapSnap = await getDoc(bootstrapRef);

    if (!bootstrapSnap.exists()) {
      if (password.length < 8) {
        throw new Error(
          'First-time President setup requires a password of at least 8 characters.'
        );
      }
      let createdUser = null;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        createdUser = cred.user;
        const cleanUsername = rawUsername.includes('@')
          ? rawUsername.split('@')[0]
          : rawUsername;
        await updateProfile(cred.user, { displayName: cleanUsername });

        const nowIso = new Date().toISOString();
        const batch = writeBatch(db);
        batch.set(doc(db, 'admins', cred.user.uid), {
          uid: cred.user.uid,
          username: cleanUsername,
          email,
          role: 'president',
          created_at: nowIso,
        });
        batch.set(bootstrapRef, {
          initialized: true,
          presidentUid: cred.user.uid,
          created_at: nowIso,
        });
        await batch.commit();

        await seedInitialWebsiteRecordsIfEmpty();
        safeSetStorage(localStorage, 'sslg_admin_logged_in', '1');
        return { uid: cred.user.uid, username: cleanUsername, role: 'president' };
      } catch (err) {
        if (createdUser) {
          try {
            await createdUser.delete();
          } catch {
            // ignore rollback delete errors
          }
          try {
            await signOut(auth);
          } catch {
            // ignore sign-out errors during rollback
          }
        }
        throw new Error(
          err?.message || 'Failed to initialize first SSLG administrator.',
          { cause: err }
        );
      }
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const adminSnap = await getDoc(doc(db, 'admins', cred.user.uid));
      if (
        !adminSnap.exists() ||
        !ALLOWED_ADMIN_ROLES.includes(adminSnap.data().role)
      ) {
        await signOut(auth);
        throw new Error(
          'Only SSLG administrators and officers may access the admin panel.'
        );
      }
      safeSetStorage(localStorage, 'sslg_admin_logged_in', '1');
      return { id: adminSnap.id, ...adminSnap.data() };
    } catch (err) {
      throw new Error(
        mapAuthError(err, 'Invalid credentials.', { context: 'admin' }),
        { cause: err }
      );
    }
  };

  const createOfficerAdminAccount = async ({ username, role, password }) => {
    if (!adminProfile || adminProfile.role !== 'president') {
      throw new Error('Only the SSLG President can create administrator accounts.');
    }
    const cleanUsername = String(username || '').trim();
    const email = usernameToAdminEmail(cleanUsername);
    const secondaryAuth = getSecondaryAuth();
    let createdOfficer = null;

    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        email,
        password
      );
      createdOfficer = cred.user;
      const newUid = cred.user.uid;

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      batch.set(doc(db, 'admins', newUid), {
        uid: newUid,
        username: cleanUsername,
        email,
        role,
        created_at: nowIso,
      });
      await batch.commit();
      return newUid;
    } catch (err) {
      if (createdOfficer) {
        try {
          await createdOfficer.delete();
        } catch {
          // ignore rollback delete errors
        }
      }
      throw new Error(
        mapAuthError(err, 'Could not create administrator account.', { context: 'admin' }),
        { cause: err }
      );
    } finally {
      try {
        await signOut(secondaryAuth);
      } catch {
        // ignore secondary sign-out errors
      }
    }
  };

  const changeStudentPassword = async (currentPassword, newPassword) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('You must be signed in to change your password.');
    }
    if (String(newPassword || '').length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    if (newPassword === currentPassword) {
      throw new Error('New password must be different from your current password.');
    }
    try {
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email,
        currentPassword
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
    } catch (err) {
      throw new Error(
        mapAuthError(err, 'Unable to update password.', { context: 'password-change' }),
        { cause: err }
      );
    }
  };

  const sendResetEmail = async (email) => {
    await sendPasswordResetEmail(auth, String(email || '').trim());
  };

  const logout = async () => {
    try {
      localStorage.removeItem('sslg_admin_logged_in');
    } catch {
      // ignore
    }
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        studentProfile,
        adminProfile,
        authLoading,
        gateOpen,
        gateView,
        gateDismissible,
        setGateView,
        openAccessGate,
        dismissGate,
        toast,
        showToast,
        registerStudent,
        loginStudent,
        resendStudentVerification,
        sendStudentPasswordReset,
        loginAdmin,
        createOfficerAdminAccount,
        seedInitialWebsiteRecordsIfEmpty,
        changeStudentPassword,
        sendResetEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
