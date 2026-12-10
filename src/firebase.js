import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const TEACHER_EMAIL = (import.meta.env.VITE_TEACHER_EMAIL || '').trim().toLowerCase();
export const STUDENT_DOMAIN = (import.meta.env.VITE_STUDENT_DOMAIN || '@aluno.educa.go.gov.br').trim();

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const studentGoogleProvider = new GoogleAuthProvider();
studentGoogleProvider.setCustomParameters({
  prompt: 'select_account',
  hd: STUDENT_DOMAIN.replace(/^@/, ''),
});
