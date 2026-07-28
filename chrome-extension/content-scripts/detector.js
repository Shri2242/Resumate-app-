// Content script — runs on job pages, detects job-like content and extracts text
// Uses a generic approach: looks for job-related keywords and extracts readable text

(function () {
  const url = window.location.href;
  const hostname = window.location.hostname;

  // Skip internal / browser pages
  const skipPrefixes = ["chrome://", "chrome-extension://", "about:", "file://"];
  if (skipPrefixes.some((p) => url.startsWith(p))) return;

  // Skip developer dashboards & non-job admin domains to prevent CSP font warnings
  const skipHostnames = [
    "vercel.com",
    "chrome.google.com",
    "chromewebstore.google.com",
    "localhost",
    "127.0.0.1",
  ];
  if (skipHostnames.some((h) => hostname.endsWith(h))) return;

  function safeSendMessage(msg) {
    try {
      if (typeof chrome !== "undefined" && chrome && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage(msg, () => {
          if (chrome.runtime.lastError) {
            // Silently swallow disconnected port or invalidated context
          }
        });
      }
    } catch (e) {
      // Ignore extension context invalidated error
    }
  }

  // Known platform detection (for better extraction)
  const knownPlatforms = {
    linkedin: {
      test: () => /linkedin\.com/i.test(hostname) && /jobs/i.test(url),
      selectors: {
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
    },
    greenhouse: {
      test: () => /greenhouse\.io/i.test(hostname),
      selectors: {
        title: [".job-post-title", "h1"],
        company: [".company-name", ".header-company-name"],
        location: [".location", ".job-post-location"],
        description: ["#content", ".job-post"],
      },
    },
    lever: {
      test: () => /lever\.co/i.test(hostname),
      selectors: {
        title: [".posting-headline h2", ".posting-title", "h2"],
        company: [".main-header-logo-text"],
        location: [".posting-headline .location", ".location"],
        description: [".post-page", ".posting-content"],
      },
    },
    ashby: {
      test: () => /ashbyhq\.com/i.test(hostname),
      selectors: {
        title: [".job-title", "h1"],
        company: [".company-name"],
        location: [".location", ".job-location"],
        description: [".job-description", ".description"],
      },
    },
    workday: {
      test: () => /myworkdayjobs\.com/i.test(hostname),
      selectors: {
        title: ["[data-automation-id='jobTitle']", "h1"],
        company: ["[data-automation-id='companyName']"],
        location: ["[data-automation-id='location']"],
        description: ["[data-automation-id='jobPostingDescription']"],
      },
    },
    indeed: {
      test: () => /indeed\.com/i.test(hostname),
      selectors: {
        title: ["[data-jk] h2 a", ".jobsearch-JobInfoHeader-title", "h1"],
        company: ["[data-company-name]", ".jobsearch-CompanyInfoContainer"],
        location: ["[data-location]", ".jobsearch-JobInfoHeader-subtitle"],
        description: ["#jobDescriptionText", ".jobsearch-jobDescriptionText"],
      },
    },
    glassdoor: {
      test: () => /glassdoor\.com/i.test(hostname),
      selectors: {
        title: [".job-title", "h1"],
        company: [".employer-name", ".jobHeader .employerName"],
        location: [".location", ".subtle"],
        description: ["#JobDescriptionContainer", ".jobDescriptionContent"],
      },
    },
    naukri: {
      test: () => /naukri\.com/i.test(hostname),
      selectors: {
        title: [".jd-header-title", "h1.title"],
        company: [".jd-header-comp-name", ".companyName"],
        location: [".jd-header-loc", ".location"],
        description: [".job-desc", ".jobDescription"],
      },
    },
  };

  // Job-related keywords for generic detection
  const JOB_KEYWORDS = [
    "job description", "requirements", "qualifications", "responsibilities",
    "apply now", "apply", "hiring", "full-time", "part-time", "contract",
    "years of experience", "bachelor", "master", "degree", "salary",
    "benefits", "about the role", "about the company", "preferred qualifications",
    "job title", "department", "location", "remote", "hybrid", "on-site",
    "resume", "cover letter", "interview", "candidate", "position",
  ];

  // ---- Detection logic ----

  function detectPlatform() {
    for (const [key, config] of Object.entries(knownPlatforms)) {
      if (config.test()) return key;
    }
    return null;
  }

  const INVALID_TITLES = [
    "jobs where you",
    "top applicant",
    "recommended for you",
    "job search",
    "search jobs",
    "linkedin",
    "similar jobs",
  ];

  function isInvalidTitle(text) {
    if (!text) return true;
    const lower = text.toLowerCase();
    return INVALID_TITLES.some((inv) => lower.includes(inv));
  }

  function getText(selectors, isTitle = false) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) {
        const txt = el.textContent.trim();
        if (isTitle && isInvalidTitle(txt)) continue;
        return txt;
      }
    }
    return "";
  }

  function getHtml(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) return el.innerText.trim();
    }
    return null;
  }

  // Generic job detection: check if the page has enough job-related keywords
  function detectGenericJob() {
    if (!document.body || !document.body.innerText) return false;
    const bodyText = document.body.innerText.toLowerCase();
    let matchCount = 0;
    for (const kw of JOB_KEYWORDS) {
      if (bodyText.includes(kw)) matchCount++;
    }
    return matchCount >= 5;
  }

  // Generic extraction: try to find the main content area
  function extractGenericContent() {
    const mainSelectors = [
      "main", "article", "[role='main']",
      ".job-description", ".job-details", ".posting-content",
      "#job-details", "#jobDescriptionText", "#content",
      ".description", ".job-desc",
    ];
    for (const sel of mainSelectors) {
      const el = document.querySelector(sel);
      if (el && el.innerText && el.innerText.trim().length > 200) {
        return el.innerText.trim();
      }
    }
    return extractReadableText();
  }

  // Extract readable text from the page (skip nav, footer, ads)
  function extractReadableText() {
    if (!document.body) return "";
    const skipTags = new Set(["SCRIPT", "STYLE", "NAV", "FOOTER", "HEADER", "ASIDE", "NOSCRIPT"]);
    const skipClasses = /nav|footer|header|sidebar|menu|breadcrumb|cookie|banner|popup|modal|advertisement|ad-/i;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (skipTags.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        const cls = typeof parent.className === "string" ? parent.className : (parent.getAttribute("class") || "");
        if (skipClasses.test(cls)) return NodeFilter.FILTER_REJECT;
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
    return texts.join("\n").slice(0, 15000);
  }

  function extractGenericTitleCompany() {
    let title = "";
    let company = "";

    const h1 = document.querySelector("h1");
    if (h1 && h1.textContent.trim()) {
      title = h1.textContent.trim();
    }

    if (!title) {
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) title = ogTitle.content;
    }

    if (!title && document.title) {
      title = document.title.split("|")[0].split("-")[0].trim();
    }

    const ogSite = document.querySelector('meta[property="og:site_name"]');
    if (ogSite) company = ogSite.content;

    const jobPostingScript = document.querySelector('script[type="application/ld+json"]');
    if (jobPostingScript) {
      try {
        const data = JSON.parse(jobPostingScript.textContent);
        if (data["@type"] === "JobPosting") {
          if (data.title) title = data.title;
          if (data.hiringOrganization?.name) company = data.hiringOrganization.name;
        }
      } catch {
        // ignore parse errors
      }
    }

    return { title, company };
  }

  // ---- Main detection ----

  function detect() {
    const platform = detectPlatform();
    let jobData = null;

    if (platform) {
      const config = knownPlatforms[platform];
      const description = getHtml(config.selectors.description);
      if (description && description.length > 100) {
        jobData = {
          platform,
          url: window.location.href,
          jobTitle: getText(config.selectors.title, true),
          company: getText(config.selectors.company),
          location: getText(config.selectors.location),
          description,
          detected: true,
          extractedAt: new Date().toISOString(),
        };
      }
    }

    if (!jobData) {
      const isJobPage = detectGenericJob();
      if (isJobPage) {
        const description = extractGenericContent();
        const { title, company } = extractGenericTitleCompany();
        if (description && description.length > 100) {
          jobData = {
            platform: "generic",
            url: window.location.href,
            jobTitle: isInvalidTitle(title) ? "" : title,
            company,
            location: "",
            description,
            detected: true,
            extractedAt: new Date().toISOString(),
          };
        }
      }
    }

    // Notify the service worker safely
    if (jobData) {
      safeSendMessage({
        type: "JOB_DETECTED",
        data: jobData,
      });
      injectInPageBanner(jobData);
    } else {
      safeSendMessage({
        type: "JOB_DETECTED",
        data: { detected: false, url: window.location.href, platform: null },
      });
    }
  }

  function injectInPageBanner(jobData) {
    if (document.getElementById("resumate-inpage-banner")) return;
    const target = document.querySelector(".job-details-jobs-unified-top-card__container--two-pane, .job-details-jobs-unified-top-card__content, .jobs-unified-top-card__content, .jobs-description-content, #job-details, .post-page, main") || document.body;
    if (!target) return;
    const banner = document.createElement("div");
    banner.id = "resumate-inpage-banner";
    banner.style.cssText = "margin: 12px 0; padding: 12px 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #166534; box-shadow: 0 2px 8px rgba(0,0,0,0.05); z-index: 999999;";
    banner.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="font-weight:600;">✨ Resumate:</span>
        <span>See your match score & tailor resume in one click.</span>
      </div>
      <button id="resumate-inpage-btn" style="background:#16a34a; color:white; border:none; padding:8px 14px; border-radius:6px; font-weight:600; font-size:12px; cursor:pointer; transition:all 0.2s;">
        Generate tailored resume (&lt; 30s)
      </button>
    `;
    target.insertBefore(banner, target.firstChild);
    document.getElementById("resumate-inpage-btn")?.addEventListener("click", () => {
      safeSendMessage({ type: "OPEN_SIDE_PANEL" });
      window.open("http://localhost:3000/?view=tailor", "_blank");
    });
  }

  setTimeout(detect, 1000);
  setTimeout(detect, 3000);

  // Dynamic observer for SPA navigation (e.g. clicking different jobs in LinkedIn list)
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(detect, 800);
    }
  }, 1000);

  document.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest(".job-card-container, .job-card-list__title, .jobs-search-results-list__list-item, [data-occludable-job-id]")) {
      setTimeout(detect, 800);
      setTimeout(detect, 2000);
    }
  });
})();
