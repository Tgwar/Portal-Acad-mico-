import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Coloque aqui o seu e-mail do Google (exatamente o mesmo das Regras do Firestore, em minúsculas)
export const TEACHER_EMAIL = 'tiago2012pnn@gmail.com';

const firebaseConfig = {
  apiKey: "AIzaSyCMNsA5v8iMwsmHaRj_3IgiEboFSPBkrGY",
  authDomain: "portal-academico-e55ff.firebaseapp.com",
  projectId: "portal-academico-e55ff",
  storageBucket: "portal-academico-e55ff.firebasestorage.app",
  messagingSenderId: "988009873086",
  appId: "1:988009873086:web:d01d1184d6944c81bde8ef"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
