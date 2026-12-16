import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyB0bZOlbpZxKskRF7O955m9NWRldj1eKrQ',
  authDomain: 'inhs-studentsphere-2627.firebaseapp.com',
  projectId: 'inhs-studentsphere-2627',
  storageBucket: 'inhs-studentsphere-2627.firebasestorage.app',
  messagingSenderId: '60774487904',
  appId: '1:60774487904:web:1995a6603f695154507005',
};

const app =
  getApps().find((existing) => existing.name === '[DEFAULT]') ||
  initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

/**
 * Secondary Firebase Auth instance used ONLY when an SSLG President creates
 * another officer/administrator account in the Admin Dashboard without
 * signing out of their current session.
 */
export function getSecondaryAuth() {
  const secondaryApp =
    getApps().find((existing) => existing.name === 'SecondaryAdminCreator') ||
    initializeApp(firebaseConfig, 'SecondaryAdminCreator');
  return getAuth(secondaryApp);
}

export { app, auth, db };
