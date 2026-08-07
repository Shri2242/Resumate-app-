import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { adminAuth } from "@/lib/firebase-admin";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { idToken, name: nameInput } = body as { idToken?: string; name?: string };
  if (!idToken) {
    return NextResponse.json({ error: "idToken is required" }, { status: 400 });
  }

  try {
    // 1. Verify the ID token via Admin SDK
    if (!adminAuth) {
      return NextResponse.json(
        { error: "Firebase Authentication is not configured on the server." },
        { status: 501 }
      );
    }
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const { uid, name: fbName, picture } = decodedToken;
    let email = decodedToken.email;

    if (!email) {
      // Fallback for private OAuth accounts (e.g. GitHub private email settings)
      email = `${uid}@github.com`;
    }

    const displayName = nameInput || fbName || email.split("@")[0] || "User";

    // 2. Upsert DB User keyed by email
    let user = await db.user.findUnique({ where: { email } });

    if (!user) {
      user = await db.user.create({
        data: {
          email,
          name: displayName,
          firebaseUid: uid,
          avatarUrl: picture || null,
          passwordHash: null,
          onboardingComplete: false,
          onboardingStep: 0,
        },
      });
    } else {
      const updateData: { firebaseUid?: string; avatarUrl?: string; name?: string } = {};
      if (!user.firebaseUid) updateData.firebaseUid = uid;
      if (!user.avatarUrl && picture) updateData.avatarUrl = picture;
      if (!user.name && displayName) updateData.name = displayName;

      if (Object.keys(updateData).length > 0) {
        user = await db.user.update({ where: { id: user.id }, data: updateData });
      }
    }

    // 3. Set standard cookie session
    await setSessionCookie(user.id);

    return NextResponse.json({
      id: user.id,
      email: user.email,
      name: user.name,
      onboardingComplete: user.onboardingComplete,
      onboardingStep: user.onboardingStep,
    });
  } catch (error: any) {
    console.error("Firebase auth verify error:", error);
    return NextResponse.json(
      { error: error?.message || "Invalid or expired Firebase ID token" },
      { status: 401 }
    );
  }
}
