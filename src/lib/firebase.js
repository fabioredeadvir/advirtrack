import { initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import { doc, getFirestore, runTransaction, serverTimestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyC19x4D2w_PRK1RDIjUex1x7e22voKBP20',
  authDomain: 'advirtrack-rede-advir.firebaseapp.com',
  projectId: 'advirtrack-rede-advir',
  storageBucket: 'advirtrack-rede-advir.firebasestorage.app',
  messagingSenderId: '54698853012',
  appId: '1:54698853012:web:b5a8bec1e836920d82ea81',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const firebaseConfigured = true;
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);

let registrationPending = null;

export function waitForRegistration() {
  return registrationPending || Promise.resolve();
}

export async function signUp(name, email, password, resume = false) {
  let release;
  let user;
  registrationPending = new Promise(resolve => { release = resolve; });
  try {
    const credential = resume ? await signInWithEmailAndPassword(auth, email, password) : await createUserWithEmailAndPassword(auth, email, password);
    user = credential.user;
    await updateProfile(user, { displayName: name });
    const profileRef = doc(db, 'usuarios', user.uid);
    await runTransaction(db, async transaction => {
      const profile = await transaction.get(profileRef);
      transaction.set(profileRef, { nome: name, email: user.email, uid: user.uid, criadoEm: profile.data()?.criadoEm || serverTimestamp() }, { merge: true });
    });
    return user;
  } catch (error) {
    if (user) {
      await signOut(auth).catch(() => undefined);
      const incomplete = new Error('A conta foi criada, mas o perfil não foi salvo. Verifique a conexão e as regras do Firestore e tente concluir o cadastro.');
      incomplete.code = 'profile-incomplete';
      throw incomplete;
    }
    throw error;
  } finally {
    registrationPending = null;
    release();
  }
}

export const resetPassword = (email) => sendPasswordResetEmail(auth, email);
export const signOutUser = () => signOut(auth);
