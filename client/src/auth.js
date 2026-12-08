// Shared authentication helpers.
import { firebaseAuth, firebaseReady, missingFirebaseSettings } from "./firebase.js";

// While the Login / Register page runs its own multi-step flow, App must not react to Firebase state changes.
export const authFlow = { busy: false };

// Returns a valid ID token. The Firebase SDK refreshes it automatically when it is about to expire.
export async function getIdToken(forceRefresh = false) {
  const user = firebaseAuth && firebaseAuth.currentUser;
  return user ? user.getIdToken(forceRefresh) : null;
}

export function assertFirebaseReady() {
  if (!firebaseReady) throw new Error("Firebase is not configured. Missing in client/.env: " + missingFirebaseSettings.join(", ") + ". See README.");
}

// Turns Firebase error codes into messages that tell the person what to do.
export function friendlyAuthError(err) {
  const map = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/user-not-found": "Incorrect email or password.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/user-disabled": "This account has been disabled. Contact the administrator.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password, then try again.",
    "auth/network-request-failed": "Network problem: cannot reach Firebase. Check your internet connection.",
    "auth/email-already-in-use": "This email already has an account. Please log in or reset your password.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed before finishing.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
    "auth/cancelled-popup-request": "A Google sign-in window is already open.",
    "auth/account-exists-with-different-credential": "An account already exists with this email using another sign-in method. Log in with that method.",
    "auth/operation-not-allowed": "This sign-in method is switched off in Firebase. In Firebase Console > Authentication > Sign-in method, enable Email/Password (and Google).",
    "auth/unauthorized-domain": "This web address is not authorised in Firebase. In Firebase Console > Authentication > Settings > Authorized domains, add: " + window.location.hostname,
    "auth/invalid-api-key": "The Firebase API key in client/.env is wrong. Copy it again from Firebase Console > Project settings.",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "The Firebase API key in client/.env is wrong. Copy it again from Firebase Console > Project settings.",
    "auth/configuration-not-found": "Firebase Authentication is not set up for this project. In Firebase Console open Authentication and click Get started.",
    "auth/requires-recent-login": "Please log in again and retry.",
  };
  return map[err && err.code] || (err && err.message) || "Something went wrong. Please try again.";
}
