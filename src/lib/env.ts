/**
 * Startup environment validation.
 *
 * Call `validateEnv()` once at application startup (e.g., in next.config.ts).
 * In production, throws immediately if any required variable is missing so
 * misconfigured deployments fail fast rather than serving broken responses.
 *
 * In development, emits warnings but never throws.
 */

interface EnvVar {
  name: string;
  required: boolean;
  description: string;
}

const ENV_VARS: EnvVar[] = [
  { name: "DATABASE_URL", required: true, description: "Prisma database connection string" },
  { name: "SESSION_SECRET", required: true, description: "HMAC session signing secret (min 32 chars)" },
  { name: "DEEPSEEK_API_KEY", required: false, description: "DeepSeek API key (falls back to z-ai-web-dev-sdk if unset)" },
  { name: "FIREBASE_SERVICE_ACCOUNT_KEY", required: false, description: "Firebase Admin service account JSON (or use individual vars below)" },
  { name: "FIREBASE_CLIENT_EMAIL", required: false, description: "Firebase Admin client email" },
  { name: "FIREBASE_PRIVATE_KEY", required: false, description: "Firebase Admin private key" },
  { name: "FIREBASE_PROJECT_ID", required: false, description: "Firebase project ID" },
  { name: "NEXT_PUBLIC_FIREBASE_API_KEY", required: false, description: "Firebase client SDK API key" },
];

export function validateEnv(): void {
  const isProd = process.env.NODE_ENV === "production";
  const missing: string[] = [];
  const warnings: string[] = [];

  for (const v of ENV_VARS) {
    const value = process.env[v.name];
    if (!value) {
      if (v.required) {
        missing.push(`  - ${v.name}: ${v.description}`);
      } else {
        warnings.push(`  - ${v.name}: ${v.description}`);
      }
    }
  }

  // Warn about optional but recommended variables
  if (warnings.length > 0) {
    console.warn(
      `[env] Optional environment variables not set (features may be degraded):\n${warnings.join("\n")}`
    );
  }

  // In production, hard-fail on missing required vars
  if (missing.length > 0) {
    const message =
      `[env] Missing required environment variables:\n${missing.join("\n")}\n` +
      "Configure these before starting the server.";
    if (isProd) {
      throw new Error(message);
    } else {
      console.warn(message);
    }
  }

  // Validate SESSION_SECRET length in production
  const secret = process.env.SESSION_SECRET;
  if (isProd && secret && secret.length < 32) {
    throw new Error(
      "[env] SESSION_SECRET must be at least 32 characters long in production. " +
      "Generate one with: openssl rand -base64 32"
    );
  }
}
