// Service Worker (background) — message routing, API calls, side panel management

import { MESSAGES, PLATFORMS } from "./shared/constants.js";
import { ApiClient } from "./shared/api-client.js";
import { checkSession, logout } from "./shared/auth.js";

// ---- Side Panel management ----

// Open the side panel when the extension icon is clicked
chrome.runtime.onInstalled.addListener((details) => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((e) => console.error("Side panel setup error:", e));

  if (details.reason === "install") {
    chrome.tabs.create({ url: "http://localhost:3000" });
  }
});

// ---- Tab change detection — update badge ----

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    const platform = detectPlatform(tab.url);
    if (platform) {
      // Set badge to indicate a supported page
      chrome.action.setBadgeText({ text: "JOB", tabId });
      chrome.action.setBadgeBackgroundColor({ color: "#2563EB", tabId });
    } else {
      chrome.action.setBadgeText({ text: "", tabId });
    }
  }
});

// ---- Message handler ----

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Always return true to keep the sendResponse channel open for async
  (async () => {
    try {
      switch (message.type) {
        case MESSAGES.JOB_DETECTED:
          await handleJobDetected(sender.tab, message.data);
          sendResponse({ ok: true });
          break;

        case MESSAGES.EXTRACT_JOB:
          const jobData = await handleExtractJob(message.url, message.force);
          sendResponse({ ok: true, jobData });
          break;

        case MESSAGES.REQUEST_ANALYSIS:
          const analysis = await handleAnalysis(message.description, message.meta);
          sendResponse({ ok: true, analysis });
          break;

        case MESSAGES.REQUEST_TAILOR:
          const tailored = await handleTailor(message.jobAnalysisId);
          sendResponse({ ok: true, tailored });
          break;

        case MESSAGES.REQUEST_COVER_LETTER:
          const letter = await handleCoverLetter(message.jobAnalysisId, message.options);
          sendResponse({ ok: true, letter });
          break;

        case MESSAGES.REQUEST_EXPORT:
          const blob = await handleExport(message.versionId);
          sendResponse({ ok: true, blob: await blob.arrayBuffer() });
          break;

        case MESSAGES.AUTH_STATUS:
          const user = await checkSession();
          sendResponse({ ok: true, user });
          break;

        case MESSAGES.COMPANY_INSIGHTS:
          const insights = await ApiClient.getCompanyInsights(
            message.company,
            message.jobTitle,
            message.jobDescription
          );
          sendResponse({ ok: true, data: insights?.data || insights });
          break;

        case "LOGOUT":
          await logout();
          sendResponse({ ok: true });
          break;

        default:
          sendResponse({ ok: false, error: "Unknown message type" });
      }
    } catch (err) {
      console.error("Service worker error:", err);
      sendResponse({ ok: false, error: err.message });
    }
  })();
  return true; // keep channel open
});

// ---- Handlers ----

async function handleJobDetected(tab, data) {
  try {
    chrome.runtime.sendMessage({
      type: MESSAGES.JOB_DATA_READY,
      data: { ...data, tabId: tab ? tab.id : null, url: tab ? tab.url : "" },
    }).catch(() => { });
  } catch (e) {
    // Ignore when side panel is closed
  }
}

async function handleExtractJob(url, force) {
  // Inject the extractor into the active tab — works on ANY page now
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs[0]) throw new Error("No active tab");

  // Skip chrome:// and extension pages
  const tabUrl = tabs[0].url || "";
  if (tabUrl.startsWith("chrome://") || tabUrl.startsWith("chrome-extension://") || tabUrl.startsWith("about:")) {
    throw new Error("Cannot extract from browser internal pages");
  }

  const results = await chrome.scripting.executeScript({
    target: { tabId: tabs[0].id },
    function: extractJobFromPage,
  });

  if (!results || !results[0] || !results[0].result) {
    throw new Error("Extraction failed - no results");
  }

  const jobData = results[0].result;
  // If force=true, always return data even if not detected as a job page
  if (force && jobData.description && jobData.description.length > 30) {
    return jobData;
  }

  return jobData;
}

async function handleAnalysis(description, meta) {
  return await ApiClient.analyzeJob(description, meta);
}

async function handleTailor(jobAnalysisId) {
  return await ApiClient.tailorResume(jobAnalysisId);
}

async function handleCoverLetter(jobAnalysisId, options) {
  return await ApiClient.generateCoverLetter(jobAnalysisId, options);
}

async function handleExport(versionId) {
  const res = await ApiClient.exportDocx(versionId);
  if (!res.ok) throw new Error("Export failed");
  return await res.blob();
}

// ---- Helpers ----

function detectPlatform(url) {
  for (const [key, config] of Object.entries(PLATFORMS)) {
    for (const pattern of config.patterns) {
      const regex = new RegExp(
        pattern.replace(/\*/g, ".*").replace(/\./g, "\\.")
      );
      if (regex.test(url)) return key;
    }
  }
  return null;
}

// This function runs in the context of the web page (injected by chrome.scripting)
// Works on ANY page — uses known platform selectors first, then generic extraction
function extractJobFromPage() {
  const hostname = window.location.hostname;
  const url = window.location.href;

  // Known platform selectors
  const PLATFORMS = {
    linkedin: {
      test: () => /linkedin\.com/i.test(hostname) && /jobs/i.test(url),
      title: [
        ".job-details-jobs-unified-top-card__job-title-link",
        ".job-details-jobs-unified-top-card__job-title",
        ".jobs-unified-top-card__job-title",
        ".jobs-details__main-content h1",
        ".jobs-details__main-content h2",
        ".job-details-jobs-unified-top-card h1",
        ".job-details-jobs-unified-top-card h2",
        ".jobs-search-results-list__list-item--active .job-card-list__title",
        ".job-details-jobs-unified-top-card .t-24",
      ],
      company: [
        ".job-details-jobs-unified-top-card__company-name",
        ".jobs-unified-top-card__company-name",
        ".job-details-jobs-unified-top-card__primary-description a",
        ".jobs-unified-top-card__subtitle-primary-grouping a",
        ".job-details-jobs-unified-top-card__company-name a",
        ".jobs-details__main-content .job-details-jobs-unified-top-card__company-name",
      ],
      location: [
        ".job-details-jobs-unified-top-card__bullet",
        ".jobs-unified-top-card__bullet",
        ".job-details-jobs-unified-top-card__primary-description span",
        ".jobs-unified-top-card__subtitle-primary-grouping span",
      ],
      description: [
        "#job-details",
        ".jobs-description__content",
        ".jobs-box__html-content",
        ".jobs-description-content__text",
        ".jobs-description",
      ],
    },
    greenhouse: {
      test: () => /greenhouse\.io/i.test(hostname),
      title: [".job-post-title", "h1"],
      company: [".company-name", ".header-company-name"],
      location: [".location", ".job-post-location"],
      description: ["#content", ".job-post"],
    },
    lever: {
      test: () => /lever\.co/i.test(hostname),
      title: [".posting-headline h2", ".posting-title", "h2"],
      company: [".main-header-logo-text"],
      location: [".posting-headline .location", ".location"],
      description: [".post-page", ".posting-content"],
    },
    ashby: {
      test: () => /ashbyhq\.com/i.test(hostname),
      title: [".job-title", "h1"],
      company: [".company-name"],
      location: [".location", ".job-location"],
      description: [".job-description", ".description"],
    },
    workday: {
      test: () => /myworkdayjobs\.com/i.test(hostname),
      title: ["[data-automation-id='jobTitle']", "h1"],
      company: ["[data-automation-id='companyName']"],
      location: ["[data-automation-id='location']"],
      description: ["[data-automation-id='jobPostingDescription']"],
    },
    indeed: {
      test: () => /indeed\.com/i.test(hostname),
      title: ["[data-jk] h2 a", ".jobsearch-JobInfoHeader-title", "h1"],
      company: ["[data-company-name]", ".jobsearch-CompanyInfoContainer"],
      location: ["[data-location]", ".jobsearch-JobInfoHeader-subtitle"],
      description: ["#jobDescriptionText", ".jobsearch-jobDescriptionText"],
    },
    glassdoor: {
      test: () => /glassdoor\.com/i.test(hostname),
      title: [".job-title", "h1"],
      company: [".employer-name"],
      location: [".location"],
      description: ["#JobDescriptionContainer", ".jobDescriptionContent"],
    },
  };

  const getText = (selList) => {
    for (const sel of selList) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return "";
  };

  const getHtml = (selList) => {
    for (const sel of selList) {
      const el = document.querySelector(sel);
      if (el && el.innerText.trim()) return el.innerText.trim();
    }
    return null;
  };

  // Try known platforms first
  let platform = null;
  let selectors = null;
  for (const [key, config] of Object.entries(PLATFORMS)) {
    if (config.test()) {
      platform = key;
      selectors = config;
      break;
    }
  }

  let title = "";
  let company = "";
  let location = "";
  let description = "";

  if (selectors) {
    title = getText(selectors.title);
    company = getText(selectors.company);
    location = getText(selectors.location);
    description = getHtml(selectors.description) || "";
  }

  // Generic fallback: extract readable text from the page
  if (!description || description.length < 100) {
    const skipTags = new Set(["SCRIPT", "STYLE", "NAV", "FOOTER", "HEADER", "ASIDE", "NOSCRIPT"]);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (skipTags.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        const text = node.textContent.trim();
        if (text.length < 3) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const texts = [];
    let node;
    while ((node = walker.nextNode())) {
      texts.push(node.textContent.trim());
    }
    description = texts.join("\n").slice(0, 15000);
  }

  // Generic title/company extraction
  if (!title) {
    const h1 = document.querySelector("h1");
    if (h1) title = h1.textContent.trim();
    if (!title) title = document.title.split("|")[0].split("-")[0].trim();
  }

  if (!company) {
    const ogSite = document.querySelector('meta[property="og:site_name"]');
    if (ogSite) company = ogSite.content;
  }

  // Check schema.org JobPosting
  const ldScript = document.querySelector('script[type="application/ld+json"]');
  if (ldScript) {
    try {
      const data = JSON.parse(ldScript.textContent);
      if (data["@type"] === "JobPosting") {
        if (data.title) title = data.title;
        if (data.hiringOrganization?.name) company = data.hiringOrganization.name;
        if (data.jobLocation?.address?.addressLocality)
          location = data.jobLocation.address.addressLocality;
      }
    } catch { }
  }

  // Determine if this looks like a job page
  const jobKeywords = [
    "job description", "requirements", "qualifications", "responsibilities",
    "apply", "hiring", "experience", "bachelor", "master", "salary",
    "benefits", "full-time", "part-time", "remote", "hybrid",
  ];
  const bodyText = description.toLowerCase();
  let matchCount = 0;
  for (const kw of jobKeywords) {
    if (bodyText.includes(kw)) matchCount++;
  }

  return {
    platform: platform || "generic",
    url,
    jobTitle: title,
    company,
    location,
    description,
    detected: description.length > 100 && matchCount >= 3,
    extractedAt: new Date().toISOString(),
  };
}
