// NextAuth.js configuration with Google OAuth provider
// Only active when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
// Falls back to the custom email/password auth when not configured.

import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

export const isGoogleAuthConfigured = !!(
  GOOGLE_CLIENT_ID &&
  GOOGLE_CLIENT_SECRET
);

export const authOptions: NextAuthOptions | null = isGoogleAuthConfigured
  ? {
      providers: [
        GoogleProvider({
          clientId: GOOGLE_CLIENT_ID!,
          clientSecret: GOOGLE_CLIENT_SECRET!,
        }),
        CredentialsProvider({
          name: "Email & Password",
          credentials: {
            email: { label: "Email", type: "email" },
            password: { label: "Password", type: "password" },
          },
          async authorize(credentials) {
            if (!credentials?.email || !credentials?.password) return null;
            const user = await db.user.findUnique({
              where: { email: credentials.email },
            });
            if (!user || !user.passwordHash) return null;
            if (!verifyPassword(credentials.password, user.passwordHash))
              return null;
            return {
              id: user.id,
              email: user.email,
              name: user.name,
            };
          },
        }),
      ],
      session: {
        strategy: "jwt",
        maxAge: 60 * 60 * 24 * 7, // 7 days
      },
      callbacks: {
        async signIn({ user, account }) {
          if (account?.provider === "google" && user.email) {
            // Create or update user in DB for Google sign-in
            const existing = await db.user.findUnique({
              where: { email: user.email },
            });
            if (!existing) {
              await db.user.create({
                data: {
                  email: user.email,
                  name: user.name || "",
                  onboardingComplete: false,
                  onboardingStep: 0,
                },
              });
            }
          }
          return true;
        },
        async jwt({ token, user }) {
          if (user) {
            const dbUser = await db.user.findUnique({
              where: { email: user.email! },
            });
            if (dbUser) {
              token.uid = dbUser.id;
              token.onboardingComplete = dbUser.onboardingComplete;
            }
          }
          return token;
        },
        async session({ session, token }) {
          if (session.user && token.uid) {
            (session.user as { id?: string }).id = token.uid as string;
            (session.user as { onboardingComplete?: boolean }).onboardingComplete =
              token.onboardingComplete as boolean;
          }
          return session;
        },
      },
      pages: {
        signIn: "/",
      },
    }
  : null;
