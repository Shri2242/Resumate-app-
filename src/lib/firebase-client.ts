import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, browserSessionPersistence, setPersistence } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const isConfigured = !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

let app: any = null;
let auth: any = null;

if (isConfigured && typeof window !== "undefined") {
  try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    // Use sessionStorage instead of IndexedDB to avoid "Database is closing/hidden"
    // errors from the browser's IndexedDB closing during hot-reload or popup flows.
    setPersistence(auth, browserSessionPersistence).catch(() => {
      // Silently ignore persistence errors — auth still works in-memory
    });
  } catch (err) {
    console.error("Failed to initialize Firebase Client SDK:", err);
  }
}

export async function signOutFirebase() {
  if (auth) {
    const { signOut } = await import("firebase/auth");
    await signOut(auth);
  }
}

export { auth, app };
export default app;
