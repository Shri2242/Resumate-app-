/**
 * Shared file name utilities.
 *
 * Centralizes sanitizeFileName which was previously duplicated in:
 * - src/app/api/export/docx/route.ts
 * - src/components/views/cover-letter-view.tsx
 */

/**
 * Sanitize a string for safe use as a file name.
 * Removes characters that are invalid on Windows/macOS/Linux file systems.
 */
export function sanitizeFileName(name: string): string {
  return name
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "_")
    .replace(/-{2,}/g, "-")
    .replace(/_{2,}/g, "_")
    .slice(0, 200)
    .trim();
}
