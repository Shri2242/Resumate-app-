// Frontend API client helpers.
// Handles 401 by redirecting to login (clears stale session).

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    // On 401 Unauthorized, the session has expired.
    // Clear the client-side auth state and redirect to login.
    if (res.status === 401) {
      // Use a custom event so the app shell can handle the redirect
      // without importing the store here (avoids circular deps).
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    }
    const message =
      (data && typeof data === "object" && "error" in data
        ? String((data as Record<string, unknown>).error)
        : typeof data === "string"
          ? data
          : `Request failed (${res.status})`) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}
