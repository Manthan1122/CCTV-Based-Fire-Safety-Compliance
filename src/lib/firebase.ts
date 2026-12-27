import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getFirestore, Firestore } from "firebase/firestore";
import { getAuth, signInAnonymously, Auth, User } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

// Prevent duplicate Firebase initialization during Vite HMR reloads
const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db: Firestore = getFirestore(app);
export const auth: Auth = getAuth(app);

let pendingAuthPromise: Promise<User | null> | null = null;
let authDisabledWarningLogged = false;

/**
 * Ensures there is an authenticated Firebase user via Anonymous Auth.
 * Does NOT alter any UI or weaken Firestore security rules if disabled.
 */
export async function ensureAnonymousAuth(): Promise<User | null> {
  if (!isFirebaseConfigured) return null;
  if (auth.currentUser) return auth.currentUser;

  if (!pendingAuthPromise) {
    pendingAuthPromise = signInAnonymously(auth)
      .then((cred) => cred.user)
      .catch((error: any) => {
        const code = String(error?.code || "");
        if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
          if (!authDisabledWarningLogged) {
            authDisabledWarningLogged = true;
            console.warn(
              "[Firebase] Anonymous Authentication is not enabled in the Firebase Console. Enable Sign-in method -> Anonymous to allow authenticated Firestore writes."
            );
          }
        } else {
          console.warn("[Firebase] Anonymous sign-in failed:", code || error?.message || error);
        }
        return null;
      })
      .finally(() => {
        pendingAuthPromise = null;
      });
  }

  return pendingAuthPromise;
}
