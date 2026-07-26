// Supabase client utilities
// Only active when NEXT_PUBLIC_SUPABASE_URL is set in environment.
// Falls back gracefully to local storage when Supabase is not configured.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const isSupabaseConfigured = !!(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY
);

// Public client (uses anon key — safe for client-side if needed, respects RLS)
let publicClient: SupabaseClient | null = null;

// Admin client (uses service role key — bypasses RLS, server-only!)
let adminClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!publicClient) {
    publicClient = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);
  }
  return publicClient;
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured || !SUPABASE_SERVICE_KEY) return null;
  if (!adminClient) {
    adminClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

// ---- Storage helpers ----

const BUCKET_NAME = "resumate-files";

/**
 * Upload a file to Supabase Storage.
 * Returns the public URL (if bucket is public) or the storage path.
 * Falls back to null if Supabase is not configured.
 */
export async function uploadFile(
  userId: string,
  fileName: string,
  fileData: Buffer,
  contentType: string
): Promise<{ path: string; url: string | null } | null> {
  const admin = getSupabaseAdmin();
  if (!admin) return null;

  const filePath = `${userId}/${Date.now()}-${fileName}`;

  const { error } = await admin.storage
    .from(BUCKET_NAME)
    .upload(filePath, fileData, {
      contentType,
      upsert: false,
    });

  if (error) {
    console.error("Supabase upload error:", error.message);
    return null;
  }

  // Try to get public URL
  const { data } = admin.storage.from(BUCKET_NAME).getPublicUrl(filePath);

  return {
    path: filePath,
    url: data?.publicUrl || null,
  };
}

/**
 * Download a file from Supabase Storage.
 */
export async function downloadFile(
  path: string
): Promise<Buffer | null> {
  const admin = getSupabaseAdmin();
  if (!admin) return null;

  const { data, error } = await admin.storage
    .from(BUCKET_NAME)
    .download(path);

  if (error) {
    console.error("Supabase download error:", error.message);
    return null;
  }

  return Buffer.from(await data.arrayBuffer());
}

/**
 * Delete a file from Supabase Storage.
 */
export async function deleteFile(path: string): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (!admin) return false;

  const { error } = await admin.storage.from(BUCKET_NAME).remove([path]);
  return !error;
}
