// Shared constants — platform configs, API base URL, message types

// The web dashboard's API base URL.
// Change this to your deployed dashboard URL in production.
export const API_BASE = "http://localhost:3000";

// Supported job platforms and their detection rules
export const PLATFORMS = {
  linkedin: {
    name: "LinkedIn",
    patterns: ["linkedin.com/jobs/*", "*.linkedin.com/jobs/*"],
    selectors: {
      jobCard: [".jobs-unified-top-card", ".job-details-jobs-unified-top-card"],
      title: [".job-details-jobs-unified-top-card__job-title", ".t-24.t-bold"],
      company: [
        ".job-details-jobs-unified-top-card__company-name",
        ".jobs-unified-top-card__company-name",
      ],
      location: [
        ".job-details-jobs-unified-top-card__bullet",
        ".jobs-unified-top-card__bullet",
      ],
      description: [
        ".jobs-description__content",
        ".jobs-box__html-content",
        "#job-details",
      ],
    },
  },
  greenhouse: {
    name: "Greenhouse",
    patterns: ["boards.greenhouse.io/*"],
    selectors: {
      jobCard: [".job-post-container", "#content"],
      title: [".job-post-title", "h1"],
      company: [".company-name", ".header-company-name"],
      location: [".location", ".job-post-location"],
      description: ["#content", ".job-post", "body"],
    },
  },
  lever: {
    name: "Lever",
    patterns: ["jobs.lever.co/*"],
    selectors: {
      jobCard: [".posting-page", ".posting"],
      title: [".posting-headline h2", ".posting-title", "h2"],
      company: [".posting-headline .sort-by-time", ".main-header-logo-text"],
      location: [".posting-headline .location", ".location"],
      description: [".post-page", ".posting-content", "body"],
    },
  },
  ashby: {
    name: "Ashby",
    patterns: ["jobs.ashbyhq.com/*"],
    selectors: {
      jobCard: [".job-board-container", "#job-board"],
      title: [".job-title", "h1"],
      company: [".company-name", ".employer-name"],
      location: [".location", ".job-location"],
      description: [".job-description", ".description", "body"],
    },
  },
  workday: {
    name: "Workday",
    patterns: ["*.myworkdayjobs.com/*"],
    selectors: {
      jobCard: ["[data-automation-id='jobPostingHeader']", ".css-1j5ij9t"],
      title: ["[data-automation-id='jobTitle']", "h1"],
      company: ["[data-automation-id='companyName']", ".company-name"],
      location: ["[data-automation-id='location']", ".location"],
      description: ["[data-automation-id='jobPostingDescription']", ".job-description"],
    },
  },
};

// Message types for extension communication
export const MESSAGES = {
  JOB_DETECTED: "JOB_DETECTED",
  JOB_DATA_READY: "JOB_DATA_READY",
  REQUEST_ANALYSIS: "REQUEST_ANALYSIS",
  ANALYSIS_COMPLETE: "ANALYSIS_COMPLETE",
  REQUEST_TAILOR: "REQUEST_TAILOR",
  TAILOR_COMPLETE: "TAILOR_COMPLETE",
  REQUEST_COVER_LETTER: "REQUEST_COVER_LETTER",
  COVER_LETTER_READY: "COVER_LETTER_READY",
  REQUEST_EXPORT: "REQUEST_EXPORT",
  AUTH_STATUS: "AUTH_STATUS",
  OPEN_SIDE_PANEL: "OPEN_SIDE_PANEL",
  EXTRACT_JOB: "EXTRACT_JOB",
  COMPANY_INSIGHTS: "COMPANY_INSIGHTS",
};

// Storage keys
export const STORAGE = {
  AUTH_TOKEN: "resumate_auth_token",
  USER: "resumate_user",
  SETTINGS: "resumate_settings",
};
