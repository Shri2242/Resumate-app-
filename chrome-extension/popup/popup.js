// Popup logic — status, auth check, quick stats, open side panel

import { MESSAGES, API_BASE } from "../shared/constants.js";
import { checkSession } from "../shared/auth.js";

const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const statusSub = document.getElementById("status-sub");
const authLoading = document.getElementById("auth-loading");
const authLoggedOut = document.getElementById("auth-logged-out");
const authLoggedIn = document.getElementById("auth-logged-in");
const userEmail = document.getElementById("user-email");
const quickStats = document.getElementById("quick-stats");
const statApps = document.getElementById("stat-apps");
const statScore = document.getElementById("stat-score");
const statDeadlines = document.getElementById("stat-deadlines");
const openPanelBtn = document.getElementById("open-panel");
const openDashboardBtn = document.getElementById("open-dashboard");

// ---- Check current tab for job detection ----

async function checkCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) {
      updateStatus("inactive", "No active page", "");
      return;
    }

    // Ask the service worker to extract job data
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url },
      (response) => {
        if (chrome.runtime.lastError || !response || !response.ok) {
          updateStatus("inactive", "Not a job page", "Visit LinkedIn, Greenhouse, Lever, Ashby, or Workday");
          return;
        }
        const job = response.jobData;
        if (job && job.description && job.description.length > 100) {
          updateStatus(
            "active",
            `Job detected: ${job.jobTitle || "Untitled"}`,
            job.company || job.platform
          );
        } else {
          updateStatus("inactive", "Page not recognized", "Supported: LinkedIn, Greenhouse, Lever, Ashby, Workday");
        }
      }
    );
  } catch {
    updateStatus("inactive", "Unable to check page", "");
  }
}

function updateStatus(state, text, sub) {
  statusDot.className = `status-indicator ${state}`;
  statusText.textContent = text;
  statusSub.textContent = sub;
}

// ---- Check auth session ----

async function checkAuth() {
  try {
    const user = await checkSession();
    authLoading.classList.add("hidden");
    if (user) {
      authLoggedIn.classList.remove("hidden");
      userEmail.textContent = user.email;
      loadQuickStats();
    } else {
      authLoggedOut.classList.remove("hidden");
    }
  } catch {
    authLoading.classList.add("hidden");
    authLoggedOut.classList.remove("hidden");
  }
}

// ---- Quick stats ----

async function loadQuickStats() {
  try {
    const res = await fetch(`${API_BASE}/api/dashboard`, {
      credentials: "include",
    });
    if (!res.ok) return;
    const data = await res.json();
    quickStats.classList.remove("hidden");
    statApps.textContent = data.stats.totalApplications || 0;
    statScore.textContent = `${data.stats.avgScore || 0}%`;
    statDeadlines.textContent = data.upcomingDeadlines?.length || 0;
  } catch {
    // ignore
  }
}

// ---- Button handlers ----

openPanelBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    await chrome.sidePanel.open({ tabId: tab.id });
    await chrome.sidePanel.setOptions({
      tabId: tab.id,
      path: "side-panel/panel.html",
      enabled: true,
    });
  }
});

openDashboardBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: API_BASE });
});

// ---- Init ----

checkCurrentTab();
checkAuth();
