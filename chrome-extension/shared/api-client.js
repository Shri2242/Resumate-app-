// API client — wraps all backend API calls
// Uses Bearer token auth (stored from login) with cookie fallback.

import { API_BASE } from "./constants.js";
import { getAuthToken } from "./auth.js";

async function getAuthHeaders() {
  const token = await getAuthToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

async function api(path, options = {}) {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(options.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && data.error
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const ApiClient = {
  // ---- Profile ----
  getProfile: () => api("/api/resume"),

  // ---- Job Analysis ----
  analyzeJob: (description, meta = {}) =>
    api("/api/analysis/match", {
      method: "POST",
      body: JSON.stringify({ description, ...meta }),
    }),

  getJobs: () => api("/api/jobs"),
  getJob: (id) => api(`/api/jobs/${id}`),

  // ---- Resume Tailoring ----
  tailorResume: (jobAnalysisId) =>
    api("/api/tailor/resume", {
      method: "POST",
      body: JSON.stringify({ jobAnalysisId }),
    }),

  // ---- Cover Letter ----
  generateCoverLetter: (jobAnalysisId, { tone, length, template } = {}) =>
    api("/api/tailor/cover-letter", {
      method: "POST",
      body: JSON.stringify({ jobAnalysisId, tone, length, template }),
    }),

  // ---- Export ----
  exportDocx: async (versionId) => {
    const authHeaders = await getAuthHeaders();
    return fetch(`${API_BASE}/api/export/docx`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ versionId }),
    });
  },

  // ---- Settings ----
  getSettings: () => api("/api/settings"),

  // ---- Templates ----
  getTemplates: () => api("/api/templates"),

  // ---- Strength ----
  getStrength: () => api("/api/resume/strength"),
  analyzeStrength: () =>
    api("/api/resume/strength", { method: "POST" }),

  // ---- Dashboard ----
  getDashboard: () => api("/api/dashboard"),

  // ---- Auth ----
  checkAuth: () => api("/api/auth/me"),

  // ---- Company Insights ----
  getCompanyInsights: (company, jobTitle, jobDescription) =>
    api("/api/company-insights", {
      method: "POST",
      body: JSON.stringify({ company, jobTitle, jobDescription }),
    }),

  downloadCompanyReport: async (companyIntelligence) => {
    const authHeaders = await getAuthHeaders();
    return fetch(`${API_BASE}/api/company-insights/report`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ companyIntelligence }),
    });
  },

  // ---- Company Reviews ----
  getCompanyReviews: (company) => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    return api(`/api/company-reviews?company=${encodeURIComponent(company)}&tz=${encodeURIComponent(tz)}`);
  },
};
