import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Coloque aqui o seu e-mail de professor (em minúsculas, igual às Regras do Firestore)
export const TEACHER_EMAIL = 'tiago2012pnn@gmail.com';

// Domínio institucional obrigatório para alunos no login Google
export const STUDENT_DOMAIN = '@aluno.educa.go.gov.br';

// Recoloque aqui os dados reais do seu projeto Firebase
const firebaseConfig = {
  apiKey: "AIzaSyCMNsA5v8iMwsmHaRj_3IgiEboFSPBkrGYI",
  authDomain: "portal-academico-e55ff.firebaseapp.com",
  projectId: "portal-academico-e55ff",
  storageBucket: "portal-academico-e55ff.firebasestorage.app",
  messagingSenderId: "988009873086",
  appId: "1:988009873086:web:d01d1184d6944c81bde8ef"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Provedor do Professor (aceita sua conta Google normalmente)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Provedor do Aluno (sugere automaticamente contas @aluno.educa.go.gov.br)
export const studentGoogleProvider = new GoogleAuthProvider();
studentGoogleProvider.setCustomParameters({
  prompt: 'select_account',
  hd: 'aluno.educa.go.gov.br',
});
