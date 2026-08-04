import { getApps, initializeApp, cert, getApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";

let app: App | undefined;
let _adminAuth: Auth | null = null;

if (!getApps().length) {
  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    const projectId = process.env.FIREBASE_PROJECT_ID;

    if (serviceAccountJson) {
      const serviceAccount = JSON.parse(serviceAccountJson);
      app = initializeApp({ credential: cert(serviceAccount) });
    } else if (clientEmail && privateKey && projectId) {
      // Normalize escaped newlines (common when credentials are stored in .env)
      const formattedKey = privateKey.replace(/\\n/g, "\n");
      app = initializeApp({
        credential: cert({ projectId, clientEmail, privateKey: formattedKey }),
      });
    } else {
      // No credentials provided.
      // In production this is a hard failure — Firebase token verification cannot work.
      // In development we emit a warning and skip initialization so the app still boots.
      if (process.env.NODE_ENV === "production") {
        console.error(
          "[firebase-admin] No Firebase Admin credentials found. " +
          "Set FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_CLIENT_EMAIL + " +
          "FIREBASE_PRIVATE_KEY + FIREBASE_PROJECT_ID. " +
          "Firebase token verification will fail on all requests."
        );
      } else {
        console.warn(
          "[firebase-admin] No Firebase Admin credentials provided. " +
          "Firebase ID token verification is disabled in this environment."
        );
      }
      // Leave app undefined — adminAuth will be null, handled gracefully in auth.ts
    }
  } catch (error) {
    console.error("[firebase-admin] Initialization error:", error);
    // Do not rethrow — a bad credential should degrade gracefully, not crash the server.
  }
} else {
  app = getApp();
}

// adminAuth is null when Firebase is not configured.
// Callers in auth.ts already guard: `if (adminAuth) { ... }`
_adminAuth = app ? getAuth(app) : null;

export const adminAuth = _adminAuth;
export default app;
