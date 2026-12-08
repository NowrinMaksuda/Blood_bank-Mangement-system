// The ONLY place where the Firebase web SDK is configured. Values come from client/.env (VITE_FIREBASE_*).
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// storageBucket / messagingSenderId are optional for sign-in; the other four are required.
const required = ["apiKey", "authDomain", "projectId", "appId"];
export const missingFirebaseSettings = required.filter((k) => !config[k]).map((k) => "VITE_FIREBASE_" + k.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase());
export const firebaseReady = missingFirebaseSettings.length === 0;
if (!firebaseReady) console.warn("Firebase is not configured. Missing in client/.env: " + missingFirebaseSettings.join(", "));

// Sessions persist in the browser (IndexedDB) by default and ID tokens refresh automatically.
export const firebaseAuth = firebaseReady ? getAuth(initializeApp(config)) : null;
