// NextAuth API route — only mounts when Google OAuth is configured.
// When not configured, this route returns 404 and the custom auth is used instead.

import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth-providers/nextauth-config";

const notConfiguredHandler = () =>
  new Response("NextAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.", {
    status: 404,
  });

const handler = authOptions ? NextAuth(authOptions) : notConfiguredHandler;

export { handler as GET, handler as POST };
