// Admin page: Firebase setup (the game's public web config), passwordless email-link sign-in and the admin check.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

// Public by design (it ships in every copy of the game): Witch-Idle firebase/web-config.json.
const CONFIG = {
  apiKey: 'AIzaSyDg0XM9tAV-GOdCjmILMEpxrYlERBgGlSQ',
  authDomain: 'hollowmere-camelot.firebaseapp.com',
  projectId: 'hollowmere-camelot',
  storageBucket: 'hollowmere-camelot.firebasestorage.app',
  messagingSenderId: '490267700841',
  appId: '1:490267700841:web:3d75914b949b0460aa7cf8',
};

const EMAIL_KEY = 'hm-admin-email';

export const app = initializeApp(CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

const store = {
  get: () => { try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; } },
  set: (v) => { try { localStorage.setItem(EMAIL_KEY, v); } catch { /* private window: asked again on return */ } },
  clear: () => { try { localStorage.removeItem(EMAIL_KEY); } catch { /* nothing to clear */ } },
};

/** Sends the sign-in link; the link comes back to this same page. */
export async function sendLink(email) {
  await sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
  store.set(email);
}

/** True when this page was opened from a sign-in email. */
export const isReturnLink = () => isSignInWithEmailLink(auth, location.href);

/** The email saved when the link was sent (empty on another device or browser). */
export const savedEmail = () => store.get();

/** Finishes the email-link sign-in and removes the link from the address bar. */
export async function finishLink(email) {
  await signInWithEmailLink(auth, email, location.href);
  store.clear();
  history.replaceState(null, '', location.pathname);
}

export const onUser = (fn) => onAuthStateChanged(auth, fn);
export const logOut = () => signOut(auth);

/** The signed-in admin's ID token for our own server functions ('' when signed out). */
export const idToken = async () => (auth.currentUser ? auth.currentUser.getIdToken() : '');

/** Admins are listed in admins/{uid} (created in the Firebase console); the rules let a user read only their own. */
export async function isAdmin(uid) {
  try {
    return (await getDoc(doc(db, 'admins', uid))).exists();
  } catch {
    return false;
  }
}

/** A short, readable message for a Firebase error. */
export function errText(e) {
  const code = (e && e.code) || '';
  const known = {
    'permission-denied': 'Not allowed (the Firestore rules refused this).',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/invalid-action-code': 'This sign-in link is old or was already used. Send a new one.',
    'auth/expired-action-code': 'This sign-in link has expired. Send a new one.',
    'auth/operation-not-allowed': 'Email-link sign-in is not turned on in the Firebase console yet.',
    'auth/unauthorized-continue-uri': 'This website is not an authorized domain in Firebase Authentication yet.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes.',
    unavailable: 'Offline or Firebase is unreachable. Try again.',
  };
  return known[code] || (e && e.message) || 'Something went wrong.';
}
