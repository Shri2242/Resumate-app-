import { getApps, initializeApp, cert, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

let app: any;

if (!getApps().length) {
  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    const projectId = process.env.FIREBASE_PROJECT_ID;

    if (serviceAccountJson) {
      const serviceAccount = JSON.parse(serviceAccountJson);
      app = initializeApp({
        credential: cert(serviceAccount),
      });
    } else if (clientEmail && privateKey && projectId) {
      // Clean private key formatting (escaped newlines)
      const formattedKey = privateKey.replace(/\\n/g, "\n");
      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey: formattedKey,
        }),
      });
    } else {
      console.warn(
        "No Firebase Admin credentials provided. Verification might fail."
      );
      // Fallback for container-internal default initialization
      app = initializeApp();
    }
  } catch (error) {
    console.error("Firebase admin initialization error:", error);
  }
} else {
  app = getApp();
}

export const adminAuth = getAuth(app);
export default app;
