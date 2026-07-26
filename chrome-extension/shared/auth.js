// Auth utilities — token storage, session checking, login/logout
// Uses Bearer token auth so the extension works cross-origin.

import { API_BASE, STORAGE } from "./constants.js";

export async function getAuthToken() {
  const result = await chrome.storage.local.get(STORAGE.AUTH_TOKEN);
  return result[STORAGE.AUTH_TOKEN] || null;
}

export async function setAuthToken(token, user) {
  await chrome.storage.local.set({
    [STORAGE.AUTH_TOKEN]: token,
    [STORAGE.USER]: user,
  });
}

export async function getUser() {
  const result = await chrome.storage.local.get(STORAGE.USER);
  return result[STORAGE.USER] || null;
}

export async function clearAuth() {
  await chrome.storage.local.remove([STORAGE.AUTH_TOKEN, STORAGE.USER]);
}

// Check session: try Bearer token first, fall back to cookie
export async function checkSession() {
  // 1. Try Bearer token (stored from previous login)
  const token = await getAuthToken();
  if (token) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) return data.user;
      }
    } catch {
      // token might be expired — fall through
    }
  }

  // 2. Try cookie-based auth (if user is logged into the dashboard in same browser)
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        // Store the token for future use
        await fetchAndStoreToken();
        return data.user;
      }
    }
  } catch {
    // ignore
  }

  return null;
}

// Fetch the session token from the dashboard (uses cookie) and store it
// so the extension can use it as a Bearer token for subsequent requests.
export async function fetchAndStoreToken() {
  try {
    const res = await fetch(`${API_BASE}/api/auth/token`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      if (data.token && data.user) {
        await setAuthToken(data.token, data.user);
        return data.token;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export async function login(email, password) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Login failed");
  }
  const user = await res.json();
  // Fetch and store the token for extension use
  await fetchAndStoreToken();
  return user;
}

export async function logout() {
  const token = await getAuthToken();
  // Try cookie logout
  await fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  await clearAuth();
}
