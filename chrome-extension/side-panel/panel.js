// Side panel logic — LetMeApply-style UI with keyword match gauge, skills, actions

import { MESSAGES, API_BASE } from "../shared/constants.js";
import { ApiClient } from "../shared/api-client.js";
import { checkSession } from "../shared/auth.js";

// State
let currentJob = null;
let analysisResult = null;
let tailorResult = null;
let coverLetterResult = null;
let analysisInProgress = false;

// ---- Init ----

function resetAnalysisUI() {
  document.getElementById("analysis-results")?.classList.add("hidden");
  const analyzeBtn = document.getElementById("analyze-btn");
  if (analyzeBtn) {
    analyzeBtn.textContent = "Analyze Match";
    analyzeBtn.disabled = false;
  }
  document.getElementById("company-reviews-section")?.classList.add("hidden");
  document.getElementById("company-intelligence-section")?.classList.add("hidden");
  document.getElementById("company-intel-placeholder")?.classList.remove("hidden");
  document.getElementById("match-sticky-actions")?.classList.add("hidden");
  analysisResult = null;
  tailorResult = null;
  coverLetterResult = null;
}

async function init() {
  // Setup buttons FIRST so they always work, even if network calls fail
  setupButtons();

  try {
    let user = await checkSession();
    if (!user) {
      showSection("auth-gate");
      updateStatus("inactive", "Authentication required");
      return;
    }

    // Check current tab for job
    await checkCurrentTab();

    // Listen for tab switching to dynamically update context
    chrome.tabs.onActivated.addListener(async () => {
      try {
        await handleTabChange(false);
      } catch (e) {
        console.error("Tab switch error:", e);
      }
    });

    // Listen for navigation inside the active tab
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === "complete") {
        try {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (activeTab && activeTab.id === tabId) {
            await handleTabChange(false);
          }
        } catch (e) {
          console.error("Tab update error:", e);
        }
      }
    });
  } catch (err) {
    console.warn("[init] Initialization error (buttons still active):", err);
  }
}

// ---- Tab sync & locking system ----

async function handleTabChange(forced = false) {
  if (analysisInProgress) {
    return;
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !tab.url) {
      document.getElementById("sync-banner")?.classList.add("hidden");
      return;
    }

    // Skip Chrome internal URLs
    if (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://") || tab.url.startsWith("about:")) {
      document.getElementById("sync-banner")?.classList.add("hidden");
      return;
    }

    // If forced or no active analysis exists, sync immediately
    if (forced || !analysisResult) {
      document.getElementById("sync-banner")?.classList.add("hidden");
      await checkCurrentTab(tab);
      return;
    }

    // If we have an active analysis, lock and do NOT auto-switch
    if (tab.url === currentJob?.url) {
      document.getElementById("sync-banner")?.classList.add("hidden");
      return;
    }

    // Check if the new active tab is a job page to determine if we show the sync banner
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url },
      (response) => {
        const syncBanner = document.getElementById("sync-banner");
        if (chrome.runtime.lastError || !response || !response.ok) {
          syncBanner?.classList.add("hidden");
          return;
        }
        const job = response.jobData;
        if (job && job.detected && job.description && job.description.length > 50) {
          syncBanner?.classList.remove("hidden");
        } else {
          syncBanner?.classList.add("hidden");
        }
      }
    );
  } catch (err) {
    console.error("[handleTabChange] Error:", err);
  }
}

// ---- Section visibility ----

function showSection(id) {
  ["auth-gate", "no-job", "main-content"].forEach((s) => {
    document.getElementById(s).classList.add("hidden");
  });
  const el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

// ---- Check current tab ----

async function checkCurrentTab(tab = null) {
  resetAnalysisUI();
  try {
    const activeTab = tab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    if (!activeTab || !activeTab.url) {
      updateStatus("inactive", "No active page");
      showSection("no-job");
      return;
    }

    // Ask service worker to extract job from this page
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: activeTab.url },
      (response) => {
        if (chrome.runtime.lastError || !response || !response.ok) {
          updateStatus("inactive", "Cannot read this page");
          showSection("no-job");
          return;
        }
        const job = response.jobData;
        // Verify both detected status and minimum description length
        if (job && job.detected && job.description && job.description.length > 50) {
          currentJob = job;
          updateStatus("active", `Job detected: ${job.platform || "generic"}`);
          renderJob(job);
          showSection("main-content");
        } else {
          updateStatus("inactive", "No job details detected");
          showSection("no-job");
        }
      }
    );
  } catch {
    resetAnalysisUI();
    updateStatus("inactive", "Error checking page");
    showSection("no-job");
  }
}

function updateStatus(state, text) {
  const dot = document.getElementById("status-dot");
  const textEl = document.getElementById("status-text");
  dot.className = `status-dot ${state}`;
  textEl.textContent = text;
}

// ---- Render job info ----

function renderJob(job) {
  document.getElementById("job-title").textContent = job.jobTitle || "Untitled Position";
  document.getElementById("job-company").textContent = job.company || "Detected Position";
  document.getElementById("job-meta").textContent = [
    job.location,
    job.platform !== "generic" ? job.platform : "",
  ].filter(Boolean).join(" • ");
}

// ---- Analyze ----

let loadingTimeouts = [];

function showLoading(text) {
  document.getElementById("loading-text").textContent = text;
  document.getElementById("loading-overlay").classList.remove("hidden");
}

function hideLoading() {
  document.getElementById("loading-overlay").classList.add("hidden");
  loadingTimeouts.forEach(clearTimeout);
  loadingTimeouts = [];
}

async function handleAnalyze() {
  if (!currentJob?.description) {
    alert("No job description found. Try 'Extract from this page'.");
    return;
  }

  analysisInProgress = true;
  showLoading("Extracting job requirements…");
  document.getElementById("analyze-btn").disabled = true;
  document.getElementById("match-sticky-actions")?.classList.add("hidden");

  try {
    loadingTimeouts.push(setTimeout(() => showLoading("Comparing with your resume…"), 1500));
    loadingTimeouts.push(setTimeout(() => showLoading("Computing ATS match score…"), 3000));

    const meta = {
      jobTitle: currentJob.jobTitle,
      company: currentJob.company,
      location: currentJob.location,
      url: currentJob.url,
    };
    const result = await ApiClient.analyzeJob(currentJob.description, meta);
    analysisResult = result;
    renderAnalysis(result);
    document.getElementById("analysis-results").classList.remove("hidden");
    document.getElementById("match-sticky-actions")?.classList.remove("hidden");
    document.getElementById("analyze-btn").textContent = "Re-analyze";

    const compName = currentJob.company || result.job?.company || "Target Company";
    fetchCompanyReviews(compName);

    // Fetch AI Company Intelligence (was defined but never called)
    fetchCompanyIntelligence(
      compName,
      currentJob.jobTitle || result.job?.jobTitle || "",
      currentJob.description || ""
    );
  } catch (err) {
    alert(err.message || "Analysis failed. Make sure you're logged in.");
  } finally {
    analysisInProgress = false;
    hideLoading();
    document.getElementById("analyze-btn").disabled = false;
  }
}

function renderAnalysis(result) {
  const { analysis, job } = result;
  const score = Math.round(analysis.overall || 0);
  const isV2 = analysis.analysisVersion === "v2" || analysis.analysisVersion === "v3";
  const isV3 = analysis.analysisVersion === "v3";

  // Gauge
  const gauge = document.getElementById("gauge-fill");
  const circumference = 327; // 2 * PI * 52
  const offset = circumference - (score / 100) * circumference;
  gauge.style.strokeDashoffset = offset;
  gauge.setAttribute("class", `gauge-fill ${score >= 70 ? "high" : score >= 40 ? "medium" : "low"}`);
  document.getElementById("gauge-value").textContent = `${score}%`;

  // Match description - v2/v3 uses fitSummary, v1 uses keyword count
  const matched = analysis.matchedKeywords?.length || 0;
  const missing = analysis.missingCritical?.length ?? analysis.missingKeywords?.length ?? 0;
  document.getElementById("match-description").textContent =
    isV2 && analysis.fitSummary
      ? analysis.fitSummary
      : matched + missing > 0
        ? `Your resume has ${matched} out of ${matched + missing} keywords that appear in the job description.`
        : analysis.fitSummary || "";

  // Skills (matched keywords shown as skill tags — supports v3 evidenceSkills)
  if (isV3 && analysis.evidenceSkills) {
    renderSkills(analysis.evidenceSkills);
  } else {
    renderSkills(analysis.matchedKeywords);
  }

  // Key highlights (from job data)
  renderHighlights(job);

  // Qualifications (from job requirements)
  renderQualifications(job);

  if (isV2) {
    // v2/v3: separate required vs preferred missing
    document.getElementById("missing-section").classList.add("hidden");
    renderWhyMatch(analysis.whyStrongMatch);
    renderCriticalMissing(analysis.missingCritical ?? analysis.missingKeywords);
    renderPreferredMissing(analysis.missingPreferred);
    renderTransferable(analysis.transferableSkills);
    renderExpectedScore(score, analysis.expectedScoreAfterTailoring);

    // v3 only sections
    if (isV3) {
      renderRecruiterConfidence(analysis.recruiterConfidence);
      renderMatchBreakdown(analysis.matchBreakdown);
      renderOptionalMissing(analysis.missingOptional);
    } else {
      document.getElementById("recruiter-confidence-section")?.classList.add("hidden");
      document.getElementById("match-breakdown-section")?.classList.add("hidden");
      document.getElementById("optional-missing-section")?.classList.add("hidden");
    }
  } else {
    // v1 fallback: show the combined missing list
    renderMissing(analysis.missingKeywords);
    document.getElementById("recruiter-confidence-section")?.classList.add("hidden");
    document.getElementById("match-breakdown-section")?.classList.add("hidden");
    document.getElementById("optional-missing-section")?.classList.add("hidden");
  }

  // Suggestions always show
  renderSuggestions(analysis.suggestions);
}

// ---- v2: Why You're a Strong Match ----
function renderWhyMatch(bullets) {
  const section = document.getElementById("why-match-section");
  const list = document.getElementById("why-match-list");
  if (!bullets || bullets.length === 0) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  list.innerHTML = "";
  for (const b of bullets) {
    const li = document.createElement("li");
    li.style.cssText = "display:flex;gap:8px;align-items:flex-start;margin-bottom:6px;font-size:12px;line-height:1.5;";
    li.innerHTML = `<span style="color:#16a34a;flex-shrink:0;margin-top:1px;">✓</span><span>${b}</span>`;
    list.appendChild(li);
  }
}

// ---- v2: Missing Critical Skills ----
function renderCriticalMissing(keywords) {
  const section = document.getElementById("critical-missing-section");
  const container = document.getElementById("critical-missing-list");
  if (!keywords || keywords.length === 0) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  container.innerHTML = "";
  for (const kw of keywords.slice(0, 10)) {
    const tag = document.createElement("span");
    tag.className = "missing-tag";
    tag.style.cssText = "background:#fef2f2;color:#dc2626;border-color:#fca5a5;";
    tag.textContent = kw;
    container.appendChild(tag);
  }
}

// ---- v2: Missing Preferred Skills (no penalty) ----
function renderPreferredMissing(keywords) {
  const section = document.getElementById("preferred-missing-section");
  const container = document.getElementById("preferred-missing-list");
  if (!keywords || keywords.length === 0) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  container.innerHTML = "";
  for (const kw of keywords.slice(0, 10)) {
    const tag = document.createElement("span");
    tag.className = "missing-tag";
    tag.style.cssText = "background:#fffbeb;color:#d97706;border-color:#fcd34d;";
    tag.textContent = kw;
    container.appendChild(tag);
  }
}

// ---- v2: Transferable Experience ----
function renderTransferable(skills) {
  const section = document.getElementById("transferable-section");
  const container = document.getElementById("transferable-list");
  if (!skills || skills.length === 0) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  container.innerHTML = "";
  for (const s of skills.slice(0, 3)) {
    const div = document.createElement("div");
    div.style.cssText = "background:var(--bg-secondary,#f1f5f9);border-radius:8px;padding:8px 10px;margin-bottom:6px;font-size:12px;";
    const confColor = s.confidence === "high" ? "#16a34a" : s.confidence === "medium" ? "#2563eb" : "#6b7280";
    div.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
        <span style="color:var(--text-muted,#64748b)">${s.from}</span>
        <span style="color:#2563eb">→</span>
        <strong>${s.to}</strong>
        <span style="background:${confColor}22;color:${confColor};border-radius:4px;padding:0 5px;font-size:10px;font-weight:600;">${s.confidence}</span>
      </div>
      <div style="color:var(--text-muted,#64748b);font-size:11px;line-height:1.4;">${s.explanation}</div>
    `;
    container.appendChild(div);
  }
}

// ---- v2: Expected Score After Tailoring ----
function renderExpectedScore(current, expected) {
  const section = document.getElementById("expected-score-section");
  if (!expected || expected <= current) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  const gain = expected - current;
  const currentColor = current >= 70 ? "#16a34a" : current >= 40 ? "#f59e0b" : "#dc2626";
  const expectedColor = expected >= 70 ? "#16a34a" : expected >= 40 ? "#f59e0b" : "#dc2626";
  document.getElementById("expected-current").textContent = `${current}%`;
  document.getElementById("expected-current").style.color = currentColor;
  document.getElementById("expected-target").textContent = `${expected}%`;
  document.getElementById("expected-target").style.color = expectedColor;
  document.getElementById("expected-score-note").textContent =
    `Applying top suggestions could add +${gain} points to your match score.`;
}



function renderSkills(keywords) {
  const container = document.getElementById("skills-list");
  container.innerHTML = "";
  if (!keywords || keywords.length === 0) {
    container.innerHTML = '<span style="font-size:12px;color:var(--text-muted)">No matched skills</span>';
    return;
  }

  // Detect if we have v3 EvidenceSkill objects
  const isV3 = typeof keywords[0] === "object" && keywords[0] !== null && "type" in keywords[0];

  const visible = keywords.slice(0, 8);
  for (const item of visible) {
    const tag = document.createElement("span");

    if (isV3) {
      const ev = item;
      tag.className = "skill-tag v3-skill-tag";
      tag.textContent = ev.name;

      // Color-coding based on verification type
      if (ev.type === "explicit") {
        tag.style.cssText = "background:#f0fdf4; color:#166534; border:1px solid #86efac;";
      } else if (ev.type === "inferred") {
        tag.style.cssText = "background:#eff6ff; color:#1e40af; border:1px solid #93c5fd;";
      } else {
        tag.style.cssText = "background:#fefce8; color:#854d0e; border:1px solid #fde047;";
      }

      // Tooltip/title for evidence tracing
      tag.title = `${ev.type.toUpperCase()} Match: ${ev.evidence}\nFound in: ${ev.foundIn.join(", ")}`;
    } else {
      tag.className = "skill-tag";
      tag.textContent = item;
    }

    container.appendChild(tag);
  }

  if (keywords.length > 8) {
    const more = document.createElement("span");
    more.className = "skill-tag";
    more.style.background = "var(--bg-secondary)";
    more.style.color = "var(--text-muted)";
    more.textContent = `+${keywords.length - 8} more`;
    container.appendChild(more);
  }
}

// ---- v3: Recruiter Confidence ----
function renderRecruiterConfidence(rc) {
  const section = document.getElementById("recruiter-confidence-section");
  if (!rc) {
    section?.classList.add("hidden");
    return;
  }
  section?.classList.remove("hidden");

  const starsEl = document.getElementById("rc-stars");
  const scoreEl = document.getElementById("rc-score");
  const reasonEl = document.getElementById("rc-reason");

  const starsString = "★".repeat(Math.floor(rc.stars)) + (rc.stars % 1 >= 0.4 ? "½" : "") + "☆".repeat(Math.max(0, 5 - Math.ceil(rc.stars)));

  if (starsEl) starsEl.textContent = starsString;
  if (scoreEl) scoreEl.textContent = `${rc.score}% Confidence`;
  if (reasonEl) reasonEl.textContent = rc.reason;
}

// ---- v3: Match Breakdown ----
function renderMatchBreakdown(mb) {
  const section = document.getElementById("match-breakdown-section");
  const container = document.getElementById("match-breakdown-list");
  if (!mb || !container) {
    section?.classList.add("hidden");
    return;
  }
  section?.classList.remove("hidden");
  container.innerHTML = "";

  const items = [
    { label: "Overall Fit", score: mb.overall },
    { label: "Technical Skills", score: mb.skills },
    { label: "Experience", score: mb.experience },
    { label: "Projects Scale", score: mb.projects },
    { label: "Academic Profile", score: mb.education },
    { label: "Domain Expertise", score: mb.domain },
    { label: "Leadership", score: mb.leadership },
    { label: "Communication", score: mb.communication },
  ];

  for (const item of items) {
    const row = document.createElement("div");
    row.style.cssText = "display:flex; flex-direction:column; gap:2px; font-size:11px; margin-bottom:4px;";
    const color = item.score >= 70 ? "#16a34a" : item.score >= 40 ? "#f59e0b" : "#dc2626";
    row.innerHTML = `
      <div style="display:flex; justify-content:space-between; font-weight:600;">
        <span style="color:var(--text-muted)">${item.label}</span>
        <span style="color:${color}">${item.score}%</span>
      </div>
      <div style="height:4px; width:100%; background:var(--border); border-radius:2px; overflow:hidden;">
        <div style="height:100%; width:${item.score}%; background:${color}; border-radius:2px;"></div>
      </div>
    `;
    container.appendChild(row);
  }
}

// ---- v3: Missing Optional Skills ----
function renderOptionalMissing(keywords) {
  const section = document.getElementById("optional-missing-section");
  const container = document.getElementById("optional-missing-list");
  if (!keywords || keywords.length === 0) {
    section?.classList.add("hidden");
    return;
  }
  section?.classList.remove("hidden");
  container.innerHTML = "";
  for (const kw of keywords.slice(0, 10)) {
    const tag = document.createElement("span");
    tag.className = "missing-tag";
    tag.style.cssText = "background:var(--bg-secondary); color:var(--text-muted); border-color:var(--border);";
    tag.textContent = kw;
    container.appendChild(tag);
  }
}


function renderHighlights(job) {
  const container = document.getElementById("highlights-list");
  container.innerHTML = "";
  const highlights = [];
  if (job.jobType) highlights.push(job.jobType);
  if (job.experienceLevel) highlights.push(job.experienceLevel + " level");
  if (job.location) highlights.push(job.location);
  if (job.salaryRange) highlights.push(job.salaryRange);

  if (highlights.length === 0) {
    document.getElementById("highlights-section").classList.add("hidden");
    return;
  }
  document.getElementById("highlights-section").classList.remove("hidden");
  for (const h of highlights) {
    const tag = document.createElement("span");
    tag.className = "highlight-tag";
    tag.textContent = h;
    container.appendChild(tag);
  }
}

function renderQualifications(job) {
  const container = document.getElementById("qualifications-list");
  container.innerHTML = "";
  const quals = [];
  if (job.requirements?.length) quals.push(...job.requirements.slice(0, 3));
  if (job.preferred?.length) quals.push(...job.preferred.slice(0, 2));

  if (quals.length === 0) {
    document.getElementById("qualifications-section").classList.add("hidden");
    return;
  }
  document.getElementById("qualifications-section").classList.remove("hidden");
  for (const q of quals) {
    const item = document.createElement("div");
    item.className = "qualification-item";
    item.textContent = q;
    container.appendChild(item);
  }
}

function renderMissing(keywords) {
  const container = document.getElementById("missing-list");
  if (!keywords || keywords.length === 0) {
    document.getElementById("missing-section").classList.add("hidden");
    return;
  }
  document.getElementById("missing-section").classList.remove("hidden");
  container.innerHTML = "";
  for (const kw of keywords.slice(0, 12)) {
    const tag = document.createElement("span");
    tag.className = "missing-tag";
    tag.textContent = kw;
    container.appendChild(tag);
  }
}

function renderSuggestions(suggestions) {
  const container = document.getElementById("suggestions-list");
  if (!suggestions || suggestions.length === 0) {
    document.getElementById("suggestions-section").classList.add("hidden");
    return;
  }
  document.getElementById("suggestions-section").classList.remove("hidden");
  container.innerHTML = "";
  for (const s of suggestions.slice(0, 4)) {
    const div = document.createElement("div");
    div.className = "suggestion-item";
    div.innerHTML = `
      <div class="suggestion-title">${s.title}<span class="suggestion-effort effort-${s.effort}">${s.effort}</span></div>
      <div class="suggestion-why">${s.why}</div>
    `;
    container.appendChild(div);
  }
}

// ---- Tailor ----

async function handleTailor() {
  if (!analysisResult) {
    if (!currentJob || !currentJob.description) {
      alert("No job details detected on this page. Click 'Reload' or navigate to a job posting.");
      return;
    }
    await handleAnalyze();
  }
  if (!analysisResult || !analysisResult.id) {
    alert("Could not analyze job. Make sure your local server is running on http://localhost:3000 and you are logged in.");
    return;
  }

  // 1. Launch full interactive workspace in web app tab
  chrome.tabs.create({ url: `${API_BASE}/?view=tailor&jobId=${analysisResult.id}` });

  // 2. Also render in side panel dialog
  showLoading("Tailoring your resume…");
  try {
    const result = await ApiClient.tailorResume(analysisResult.id);
    tailorResult = result;
    renderTailorDialog(result);
    document.getElementById("tailor-dialog").classList.remove("hidden");
  } catch (err) {
    console.error("Tailor dialog error:", err);
  } finally {
    hideLoading();
  }
}

async function handleInterviewPrep() {
  if (!analysisResult) {
    if (!currentJob || !currentJob.description) {
      alert("No job details detected on this page. Click 'Reload' or navigate to a job posting.");
      return;
    }
    await handleAnalyze();
  }
  if (!analysisResult || !analysisResult.id) {
    alert("Could not analyze job. Make sure your local server is running on http://localhost:3000 and you are logged in.");
    return;
  }
  chrome.tabs.create({ url: `${API_BASE}/?view=interview-prep&jobId=${analysisResult.id}` });
}

async function handleOutreach() {
  if (!analysisResult) {
    if (!currentJob || !currentJob.description) {
      alert("No job details detected on this page. Click 'Reload' or navigate to a job posting.");
      return;
    }
    await handleAnalyze();
  }
  if (!analysisResult || !analysisResult.id) {
    alert("Could not analyze job. Make sure your local server is running on http://localhost:3000 and you are logged in.");
    return;
  }
  chrome.tabs.create({ url: `${API_BASE}/?view=outreach&jobId=${analysisResult.id}` });
}

function renderTailorDialog(result) {
  const body = document.getElementById("tailor-body");
  body.innerHTML = `
    <div class="change-summary-text">${result.changeSummary || ""}</div>
    <div id="changes-container"></div>
  `;
  const container = body.querySelector("#changes-container");
  for (const change of result.changes || []) {
    const div = document.createElement("div");
    div.className = "change-item";
    div.innerHTML = `
      <span class="change-badge change-${change.type}">${change.type}</span>
      <span><strong>${change.section}:</strong> ${change.description}</span>
    `;
    container.appendChild(div);
  }
}

// ---- Cover Letter ----

async function handleGenerateCL() {
  if (!analysisResult) {
    alert("Please analyze the job first.");
    return;
  }
  showLoading("Writing cover letter…");
  try {
    const tone = document.getElementById("cl-tone").value;
    const length = document.getElementById("cl-length").value;
    const template = document.getElementById("cl-template").value;
    const result = await ApiClient.generateCoverLetter(analysisResult.id, {
      tone,
      length,
      template,
    });
    coverLetterResult = result;
    document.getElementById("cl-text").value = result.content;
    updateWordCount();
  } catch (err) {
    alert(err.message || "Cover letter generation failed.");
  } finally {
    hideLoading();
  }
}

function updateWordCount() {
  const text = document.getElementById("cl-text").value;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  document.getElementById("cl-word-count").textContent = `${words} words`;
}

function copyCoverLetter() {
  const text = document.getElementById("cl-text").value;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById("cl-copy");
    const orig = btn.textContent;
    btn.textContent = "Copied!";
    setTimeout(() => (btn.textContent = orig), 1500);
  });
}

function downloadCoverLetter() {
  const text = document.getElementById("cl-text").value;
  if (!text) return;
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CoverLetter_${currentJob?.company || "General"}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Export DOCX ----

async function exportDocx() {
  if (!tailorResult) {
    alert("Generate a tailored resume first.");
    return;
  }
  showLoading("Generating DOCX…");
  try {
    const res = await ApiClient.exportDocx(tailorResult.versionId);
    if (!res.ok) throw new Error("Export failed");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Resume_${currentJob?.company || "Tailored"}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(err.message || "Export failed.");
  } finally {
    hideLoading();
  }
}

// ---- Reload page data ----

async function handleReload() {
  showLoading("Reloading page details…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.url) {
      hideLoading();
      alert("No active tab found.");
      return;
    }

    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url, force: true },
      (response) => {
        const jobData = (!chrome.runtime.lastError && response?.ok) ? response.jobData : null;
        if (jobData?.description && jobData.description.length > 30) {
          currentJob = jobData;
          updateStatus("active", `Job reloaded: ${currentJob.platform || "generic"}`);
          renderJob(currentJob);
          showSection("main-content");
          hideLoading();
          handleAnalyze();
        } else if (currentJob) {
          // Extraction failed but we have existing job data — re-analyze with what we have
          hideLoading();
          updateStatus("active", `Using saved details: ${currentJob.company || "manual"}`);
          handleAnalyze();
        } else {
          hideLoading();
          updateStatus("inactive", "Cannot read this page");
          showSection("no-job");
        }
      }
    );
  } catch (err) {
    hideLoading();
    // Even on exception, if we have existing job data, re-analyze it
    if (currentJob) {
      updateStatus("active", `Using saved details: ${currentJob.company || "manual"}`);
      handleAnalyze();
    } else {
      alert("Reload failed: " + (err.message || err));
    }
  }
}

// ---- Manual extract & Manual input dialog ----

async function handleManualExtract() {
  showLoading("Extracting page content…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab) {
      hideLoading();
      openManualDialog();
      return;
    }
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url, force: true },
      (response) => {
        hideLoading();
        if (chrome.runtime.lastError || !response || !response.ok) {
          // Auto extraction failed — open manual entry dialog
          openManualDialog();
          return;
        }
        if (response.jobData?.description && response.jobData.description.length > 20) {
          currentJob = response.jobData;
          updateStatus("active", "Job extracted");
          renderJob(currentJob);
          showSection("main-content");
          handleAnalyze();
        } else {
          // Auto extraction returned too little content — open manual entry dialog
          openManualDialog();
        }
      }
    );
  } catch {
    hideLoading();
    openManualDialog();
  }
}

function openManualDialog() {
  const dialog = document.getElementById("manual-dialog");
  if (!dialog) return;

  const titleInput = document.getElementById("manual-job-title");
  const companyInput = document.getElementById("manual-company");
  const locationInput = document.getElementById("manual-location");
  const descInput = document.getElementById("manual-description");

  if (currentJob) {
    titleInput.value = currentJob.jobTitle || "";
    companyInput.value = currentJob.company || "";
    locationInput.value = currentJob.location || "";
    descInput.value = currentJob.description || "";
  } else {
    titleInput.value = "";
    companyInput.value = "";
    locationInput.value = "";
    descInput.value = "";
  }

  dialog.classList.remove("hidden");
  titleInput?.focus();
}

function closeManualDialog() {
  const dialog = document.getElementById("manual-dialog");
  if (dialog) dialog.classList.add("hidden");
}

function saveManualJob() {
  const title = (document.getElementById("manual-job-title")?.value || "").trim();
  const company = (document.getElementById("manual-company")?.value || "").trim();
  const location = (document.getElementById("manual-location")?.value || "").trim();
  const description = (document.getElementById("manual-description")?.value || "").trim();

  if (!title) {
    alert("Please enter a Job Title.");
    document.getElementById("manual-job-title")?.focus();
    return;
  }

  if (!company) {
    alert("Please enter a Company Name.");
    document.getElementById("manual-company")?.focus();
    return;
  }

  if (!description || description.length < 20) {
    alert("Please paste a job description (at least 20 characters).");
    document.getElementById("manual-description")?.focus();
    return;
  }

  currentJob = {
    jobTitle: title,
    company: company,
    location: location || "",
    description: description,
    url: "",
    platform: "manual",
  };

  // Reset previous analysis so handleAnalyze runs fresh
  analysisResult = null;
  tailorResult = null;
  document.getElementById("analysis-results").classList.add("hidden");
  document.getElementById("match-sticky-actions")?.classList.add("hidden");

  closeManualDialog();
  renderJob(currentJob);
  updateStatus("active", "Manual entry");
  showSection("main-content");
  document.getElementById("analyze-btn").textContent = "Analyze Job";
  handleAnalyze();
}

// ---- Mark as applied ----

async function markAsApplied() {
  if (!analysisResult) {
    alert("Analyze the job first.");
    return;
  }
  try {
    await fetch(`${API_BASE}/api/history/applications`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: analysisResult.id,
        status: "applied",
        appliedAt: new Date().toISOString(),
      }),
    });
    const btn = document.getElementById("mark-applied");
    btn.style.background = "var(--success)";
    btn.style.color = "white";
    btn.innerHTML = "✓ <span>Applied!</span>";
  } catch {
    alert("Failed to mark as applied.");
  }
}

// ---- Button setup ----

function addListener(id, event, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(event, handler);
}

function setupButtons() {
  // Tab Switching logic
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabPanes = document.querySelectorAll(".tab-content-pane");

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.getAttribute("data-tab");
      
      // Toggle active states on tab buttons
      tabButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      
      // Toggle visibility on content panes
      tabPanes.forEach((pane) => {
        if (pane.id === `tab-content-${tabId}`) {
          pane.classList.remove("hidden-pane");
        } else {
          pane.classList.add("hidden-pane");
        }
      });
    });
  });

  addListener("analyze-btn", "click", handleAnalyze);
  addListener("tailor-btn", "click", handleTailor);
  addListener("cover-letter-btn", "click", () => {
    document.getElementById("cover-dialog")?.classList.remove("hidden");
  });
  addListener("reload-btn", "click", handleReload);
  addListener("mark-applied", "click", markAsApplied);
  addListener("enter-manually", "click", openManualDialog);
  addListener("open-manual-dialog-btn", "click", openManualDialog);
  addListener("manual-extract", "click", handleManualExtract);

  // Manual dialog buttons
  addListener("manual-close", "click", closeManualDialog);
  addListener("manual-cancel", "click", closeManualDialog);
  addListener("manual-save", "click", saveManualJob);

  // Dialogs
  addListener("tailor-close", "click", () => {
    document.getElementById("tailor-dialog")?.classList.add("hidden");
  });
  addListener("cover-close", "click", () => {
    document.getElementById("cover-dialog")?.classList.add("hidden");
  });
  addListener("export-docx", "click", exportDocx);
  addListener("regenerate-tailor", "click", handleTailor);

  // Cover letter
  addListener("generate-cl", "click", handleGenerateCL);
  addListener("cl-copy", "click", copyCoverLetter);
  addListener("cl-download", "click", downloadCoverLetter);
  addListener("cl-text", "input", updateWordCount);

  // Sync Active Tab
  addListener("sync-tab-btn", "click", () => handleTabChange(true));
  addListener("sync-now-btn", "click", () => handleTabChange(true));

  // Help & settings
  addListener("help-btn", "click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });
  addListener("settings-btn", "click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });

  // Prep and Outreach
  addListener("prep-btn", "click", handleInterviewPrep);
  addListener("outreach-btn", "click", handleOutreach);

  // Retry auth
  addListener("retry-auth", "click", () => window.location.reload());

  // CI Collapsible Header Toggle
  const ciHeader = document.getElementById("ci-header");
  if (ciHeader) {
    ciHeader.addEventListener("click", () => {
      const body = document.getElementById("ci-body");
      const toggleBtn = document.getElementById("ci-toggle-btn");
      if (body) {
        body.classList.toggle("hidden");
        if (toggleBtn) {
          toggleBtn.classList.toggle("collapsed");
        }
      }
    });
  }

  // PDF Research Report Download
  const downloadReportBtn = document.getElementById("ci-download-report-btn");
  if (downloadReportBtn) {
    downloadReportBtn.addEventListener("click", handleDownloadReport);
  }
}

// ---- AI Company Intelligence ----

let companyIntelligenceResult = null;

async function animateProgressSteps() {
  const steps = [
    { id: "step-profile", label: "Analysing company profile" },
    { id: "step-careers", label: "Finding careers page" },
    { id: "step-hiring", label: "Analysing hiring trends" },
    { id: "step-tech", label: "Detecting technology stack" },
    { id: "step-summary", label: "Generating AI summary" },
  ];

  for (let i = 0; i < steps.length; i++) {
    const el = document.getElementById(steps[i].id);
    if (el) {
      el.className = "step-item active";
      el.innerHTML = `<span class="step-icon">⏳</span> ${steps[i].label}…`;
      await new Promise((r) => setTimeout(r, 200));
      el.className = "step-item done";
      el.innerHTML = `<span class="step-icon">✓</span> ${steps[i].label}`;
    }
  }
}

async function handleDownloadReport() {
  if (!companyIntelligenceResult) {
    alert("Company intelligence is still loading.");
    return;
  }

  const btn = document.getElementById("ci-download-report-btn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Generating PDF Report…";
  }

  try {
    const res = await ApiClient.downloadCompanyReport(companyIntelligenceResult);
    if (!res.ok) throw new Error("Failed to generate PDF");

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const safeName = (companyIntelligenceResult.company?.name || "Company").replace(/[^a-zA-Z0-9_-]/g, "_");
    const a = document.createElement("a");
    a.href = url;
    a.download = `Company_Research_Report_${safeName}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(err.message || "Failed to download PDF report.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "📄 Download PDF Research Report";
    }
  }
}

async function fetchCompanyIntelligence(company, jobTitle, jobDescription) {
  const section = document.getElementById("company-intelligence-section");
  const skeleton = document.getElementById("ci-skeleton");
  const content = document.getElementById("ci-content");
  const badge = document.getElementById("ci-status-badge");

  if (!section) return;

  section.classList.remove("hidden");
  document.getElementById("company-intel-placeholder")?.classList.add("hidden");
  skeleton.classList.remove("hidden");
  content.classList.add("hidden");
  badge.textContent = "Researching…";
  badge.style.background = "#fef3c7";
  badge.style.color = "#b45309";

  // Start animated progress steps
  const progressPromise = animateProgressSteps();
  const fetchPromise = new Promise(async (resolve) => {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          { type: MESSAGES.COMPANY_INSIGHTS, company, jobTitle, jobDescription },
          (response) => {
            if (response && response.ok && response.data) {
              resolve(response);
            } else {
              ApiClient.getCompanyInsights(company, jobTitle, jobDescription)
                .then((r) => resolve(r))
                .catch((e) => resolve({ ok: false, error: e.message }));
            }
          }
        );
      } else {
        const r = await ApiClient.getCompanyInsights(company, jobTitle, jobDescription);
        resolve(r);
      }
    } catch (err) {
      resolve({ ok: false, error: err.message });
    }
  });

  try {
    const [_, res] = await Promise.all([progressPromise, fetchPromise]);

    if (res && res.ok && res.data) {
      companyIntelligenceResult = res.data;
      renderCompanyIntelligence(res.data);
      badge.textContent = "Live AI";
      badge.style.background = "#dcfce7";
      badge.style.color = "#15803d";
    } else {
      throw new Error("Invalid response format");
    }
  } catch (err) {
    console.warn("[CompanyIntelligence] Fetch warning:", err);
    badge.textContent = "Partial";
    badge.style.background = "#f3f4f6";
    badge.style.color = "#6b7280";
  } finally {
    skeleton.classList.add("hidden");
    content.classList.remove("hidden");
  }
}

function renderCompanyIntelligence(ci) {
  if (!ci) return;

  // Recommendation Card ("Should I Apply?") & Data Confidence Badge
  const recBadge = document.getElementById("rec-badge");
  const recHeadline = document.getElementById("rec-headline");
  const recExplanation = document.getElementById("rec-explanation");
  const dataConfidenceEl = document.getElementById("ci-data-confidence");

  if (recBadge && ci.recommendation) {
    recBadge.textContent = ci.recommendation.badge || "Good Fit";
    const badgeClass = (ci.recommendation.badge || "Good Fit").replace(/\s+/g, "-");
    recBadge.className = `rec-badge ${badgeClass}`;
    recHeadline.textContent = ci.recommendation.headline || "";
    recExplanation.textContent = ci.recommendation.explanation || "";
  }

  if (dataConfidenceEl && ci.dataConfidence) {
    const icon = ci.dataConfidence.level === "High" ? "🟢" : "🟡";
    dataConfidenceEl.textContent = `${icon} ${ci.dataConfidence.level} Confidence • ${ci.dataConfidence.label}`;
  }

  // Company Profile
  if (ci.company) {
    document.getElementById("ci-industry").textContent = ci.company.industry || "Technology";
    document.getElementById("ci-size").textContent = ci.company.size || "100+";
    document.getElementById("ci-hq").textContent = ci.company.headquarters || "Remote";
    document.getElementById("ci-founded").textContent = ci.company.founded || "N/A";
    document.getElementById("ci-ownership").textContent = ci.company.ownership || "Private";
    document.getElementById("ci-hiring-status").textContent = ci.company.hiringStatus || "Actively Hiring";
  }

  // Summary
  if (ci.summary) {
    document.getElementById("ci-summary-overview").textContent = ci.summary.overview || "";
    document.getElementById("ci-summary-products").textContent = ci.summary.products || "";
    document.getElementById("ci-summary-culture").textContent = ci.summary.culture || "";
  }

  // Explainable Application Confidence
  if (ci.applicationConfidence) {
    const score = Math.round(ci.applicationConfidence.score || 0);
    document.getElementById("ci-confidence-score").textContent = `${score}%`;
    document.getElementById("ci-confidence-bar").style.width = `${score}%`;

    const reasonsContainer = document.getElementById("ci-confidence-reasons");
    if (reasonsContainer && Array.isArray(ci.applicationConfidence.reasons)) {
      reasonsContainer.innerHTML = ci.applicationConfidence.reasons
        .map(
          (r) => `<div class="confidence-reason-item">
            <span><strong>${r.factor}:</strong> ${r.explanation}</span>
            <span>${r.score}%</span>
          </div>`
        )
        .join("");
    }
  }

  // Hiring Insights
  if (ci.hiring) {
    document.getElementById("ci-hiring-trend").textContent = ci.hiring.trend || "";
    document.getElementById("ci-hiring-remote").textContent = ci.hiring.remotePolicy || "";
    document.getElementById("ci-hiring-depts").textContent = Array.isArray(ci.hiring.departments)
      ? ci.hiring.departments.join(", ")
      : "";
  }

  // Tech Stack Chips
  const techChips = document.getElementById("ci-tech-chips");
  if (techChips && Array.isArray(ci.techStack)) {
    techChips.innerHTML = ci.techStack
      .map((tech) => `<span class="tech-chip">${tech}</span>`)
      .join("");
  }

  // Career Insights
  if (ci.careerInsights) {
    document.getElementById("ci-career-why").textContent = ci.careerInsights.whyApply || "";
    const prosEl = document.getElementById("ci-career-pros");
    if (prosEl && Array.isArray(ci.careerInsights.advantages)) {
      prosEl.innerHTML = ci.careerInsights.advantages.map((adv) => `<li>${adv}</li>`).join("");
    }
    const consEl = document.getElementById("ci-career-cons");
    if (consEl && Array.isArray(ci.careerInsights.challenges)) {
      consEl.innerHTML = ci.careerInsights.challenges.map((ch) => `<li>${ch}</li>`).join("");
    }
    document.getElementById("ci-career-bestfor").textContent = ci.careerInsights.bestFor || "";
  }

  // News List
  const newsList = document.getElementById("ci-news-list");
  if (newsList && Array.isArray(ci.news)) {
    newsList.innerHTML = ci.news
      .map(
        (n) => `<div class="news-item">
          <p class="news-item-title">${n.type ? `[${n.type}] ` : ""}${n.title}</p>
          <p class="news-item-desc">${n.summary}</p>
        </div>`
      )
      .join("");
  }

  // Quick Company Links
  if (ci.links) {
    const linkMap = {
      "link-website": ci.links.website,
      "link-careers": ci.links.careers,
      "link-linkedin": ci.links.linkedin,
      "link-glassdoor": ci.links.glassdoor,
      "link-ambitionbox": ci.links.ambitionbox,
      "link-indeed": ci.links.indeed,
      "link-levelsfyi": ci.links.levelsfyi,
      "link-crunchbase": ci.links.crunchbase,
    };

    Object.entries(linkMap).forEach(([id, url]) => {
      const el = document.getElementById(id);
      if (el) {
        if (url) {
          el.href = url;
          el.classList.remove("hidden");
        } else {
          el.classList.add("hidden");
        }
      }
    });
  }

  // Data Freshness Footer
  if (ci.dataFreshness) {
    const lastUpdatedEl = document.getElementById("ci-last-updated");
    if (lastUpdatedEl) {
      lastUpdatedEl.textContent = ci.dataFreshness.lastUpdated || "Today";
    }
  }
}

// ---- Company Reviews (Rich v2) ----

function starsHtml(rating) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.4 ? 1 : 0;
  const empty = 5 - full - half;
  return (
    "★".repeat(full) +
    (half ? "½" : "") +
    "☆".repeat(empty)
  );
}

function ratingColor(r) {
  if (r >= 4.3) return "#16a34a";
  if (r >= 3.7) return "#f59e0b";
  return "#dc2626";
}

function subRatingBar(label, score) {
  const color = ratingColor(score);
  const pct = Math.round((score / 5) * 100);
  return `
    <div class="cr-sub-row">
      <span class="cr-sub-label">${label}</span>
      <div class="cr-bar-track"><div class="cr-bar-fill" style="width:${pct}%;background:${color}"></div></div>
      <span class="cr-sub-score" style="color:${color}">${score.toFixed(1)}</span>
    </div>`;
}

function formatSalary(amount, currency) {
  if (currency === "USD") {
    if (amount >= 1000) return `$${(amount / 1000).toFixed(0)}K`;
    return `$${amount}`;
  }
  if (currency === "INR") {
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    return `₹${amount}`;
  }
  return `${amount} ${currency}`;
}

function reviewStars(r) {
  const filled = Math.round(r);
  return "★".repeat(filled) + "☆".repeat(5 - filled);
}

async function fetchCompanyReviews(companyName) {
  const section = document.getElementById("company-reviews-section");
  const loading = document.getElementById("company-reviews-loading");
  const list = document.getElementById("company-reviews-list");
  const ratingBadge = document.getElementById("company-rating-badge");

  if (!section || !companyName) return;

  section.classList.remove("hidden");
  loading.classList.remove("hidden");
  list.innerHTML = "";
  ratingBadge.classList.add("hidden");

  try {
    const res = await ApiClient.getCompanyReviews(companyName);
    loading.classList.add("hidden");

    if (res.error && !res.overallRating) {
      list.innerHTML = `<span style="color:var(--text-muted)">${res.error}</span>`;
      return;
    }

    const rating = res.overallRating ?? res.rating ?? 4.0;
    const totalReviews = res.totalReviews ?? 0;
    const hasReviews = totalReviews > 0;

    let html = "";
    ratingBadge.classList.add("hidden");

    // ── 1b. Should You Apply? Verdict Card (v3 only) ─────────
    if (res.shouldApply || res.summary) {
      const applyColor = res.shouldApply === "Yes" ? "#16a34a" : res.shouldApply === "No" ? "#dc2626" : "#f59e0b";
      const confColor = res.confidence === "High" ? "#16a34a" : res.confidence === "Low" ? "#dc2626" : "#2563eb";

      html += `<div class="cr-card" style="border-left: 4px solid ${applyColor}">
        <div class="cr-card-title" style="display:flex; justify-content:space-between; align-items:center;">
          <span>Should You Apply?</span>
          <span style="color:${applyColor}; font-weight:800; font-size:12px;">${res.shouldApply || "Consider"}</span>
        </div>
        <p style="font-size:12px; margin-bottom:8px; line-height:1.4; color:var(--text); font-weight:500;">
          ${res.summary || ""}
        </p>
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; color:var(--text-muted); border-top:1px solid var(--border); padding-top:6px;">
          <span>Data Confidence: <strong style="color:${confColor}">${res.confidence || "Medium"}</strong></span>
          <span>Verified Sources</span>
        </div>
      </div>`;
    }

    // ── 1c. Engineering Culture (v3 only) ────────────────────
    if (res.engineeringCulture) {
      html += `<div class="cr-card">
        <div class="cr-card-title">💻 Engineering Culture</div>
        <p style="font-size:11px; line-height:1.45; color:var(--text-muted);">${res.engineeringCulture}</p>
      </div>`;
    }

    // ── 1d. Career Growth (v3 only) ─────────────────────────
    if (res.careerGrowthInfo) {
      html += `<div class="cr-card">
        <div class="cr-card-title">🚀 Career Growth</div>
        <p style="font-size:11px; line-height:1.45; color:var(--text-muted);">${res.careerGrowthInfo}</p>
      </div>`;
    }

    // ── 1e. Risk Analysis (v3 only) ─────────────────────────
    if (res.riskAnalysis) {
      html += `<div class="cr-card" style="border-left: 3px solid #dc2626; background: rgba(220, 38, 38, 0.03);">
        <div class="cr-card-title" style="color:#dc2626;">⚠️ Risk Analysis</div>
        <p style="font-size:11px; line-height:1.45; color:var(--text-muted);">${res.riskAnalysis}</p>
      </div>`;
    }



    // ── 3. Salary ranges ───────────────────────────────────
    if (res.salaryRanges && res.salaryRanges.length > 0) {
      const rows = res.salaryRanges.map(s => `
        <div class="cr-salary-row">
          <div class="cr-salary-role">
            <span class="cr-salary-title">${s.role}</span>
            <span class="cr-salary-level">${s.level}</span>
          </div>
          <span class="cr-salary-range">${formatSalary(s.min, s.currency)} – ${formatSalary(s.max, s.currency)}</span>
        </div>`).join("");
      html += `<div class="cr-card">
        <div class="cr-card-title">💰 Salary Ranges</div>
        ${rows}
      </div>`;
    }

    // ── 4. Interview ───────────────────────────────────────
    if (res.interviewDifficulty || res.offerRate != null) {
      const diffColor = res.interviewDifficultyScore >= 4 ? "#dc2626"
        : res.interviewDifficultyScore >= 3 ? "#f59e0b" : "#16a34a";
      html += `<div class="cr-card cr-interview">
        <div class="cr-card-title">🎯 Interview Process</div>
        <div class="cr-interview-row">
          ${res.interviewDifficulty ? `<div class="cr-interview-chip" style="background:${diffColor}22;color:${diffColor};border:1px solid ${diffColor}55">${res.interviewDifficulty}</div>` : ""}
          ${res.offerRate != null ? `<div class="cr-interview-stat"><span>${res.offerRate}%</span><span class="cr-stat-label">Offer Rate</span></div>` : ""}
        </div>
      </div>`;
    }

    // ── 4b. Quick Links Card (v3 only) ─────────────────────
    if (res.links) {
      html += `<div class="cr-card">
        <div class="cr-card-title">🔗 Quick Company Links</div>
        <div class="cr-links-grid" style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">
          ${res.links.website ? `<a href="${res.links.website}" target="_blank" class="cr-link-btn" style="font-size:11px; padding:4px 8px; border:1px solid var(--border); border-radius:4px; text-decoration:none; color:var(--primary); font-weight:600; background:var(--bg-card);">Website</a>` : ""}
          ${res.links.careers ? `<a href="${res.links.careers}" target="_blank" class="cr-link-btn" style="font-size:11px; padding:4px 8px; border:1px solid var(--border); border-radius:4px; text-decoration:none; color:var(--primary); font-weight:600; background:var(--bg-card);">Careers</a>` : ""}
          ${res.links.glassdoor ? `<a href="${res.links.glassdoor}" target="_blank" class="cr-link-btn" style="font-size:11px; padding:4px 8px; border:1px solid var(--border); border-radius:4px; text-decoration:none; color:var(--primary); font-weight:600; background:var(--bg-card);">Glassdoor</a>` : ""}
          ${res.links.ambitionbox ? `<a href="${res.links.ambitionbox}" target="_blank" class="cr-link-btn" style="font-size:11px; padding:4px 8px; border:1px solid var(--border); border-radius:4px; text-decoration:none; color:var(--primary); font-weight:600; background:var(--bg-card);">AmbitionBox</a>` : ""}
          ${res.links.linkedin ? `<a href="${res.links.linkedin}" target="_blank" class="cr-link-btn" style="font-size:11px; padding:4px 8px; border:1px solid var(--border); border-radius:4px; text-decoration:none; color:var(--primary); font-weight:600; background:var(--bg-card);">LinkedIn</a>` : ""}
        </div>
      </div>`;
    }

    // ── 5. Pros & Cons ─────────────────────────────────────
    if ((res.pros?.length > 0) || (res.cons?.length > 0)) {
      const prosHtml = (res.pros ?? []).map(p => `<li class="cr-pro-item"><span class="cr-bullet-pro">+</span>${p}</li>`).join("");
      const consHtml = (res.cons ?? []).map(c => `<li class="cr-con-item"><span class="cr-bullet-con">−</span>${c}</li>`).join("");
      html += `<div class="cr-card">
        <div class="cr-card-title">👍 Pros &amp; Cons</div>
        <div class="cr-pros-cons">
          <div class="cr-pros-col">
            <div class="cr-pc-header" style="color:#16a34a">Pros</div>
            <ul class="cr-pc-list">${prosHtml}</ul>
          </div>
          <div class="cr-cons-col">
            <div class="cr-pc-header" style="color:#dc2626">Cons</div>
            <ul class="cr-pc-list">${consHtml}</ul>
          </div>
        </div>
      </div>`;
    }

    // ── 6. Review cards ────────────────────────────────────
    if (res.reviews && res.reviews.length > 0) {
      const cards = res.reviews.map(r => {
        const starColor = ratingColor(r.rating);
        return `<div class="cr-review-card">
          <div class="cr-review-header">
            <div>
              <div class="cr-review-role">${r.role}</div>
              <div class="cr-review-stars" style="color:${starColor}">${reviewStars(r.rating)}</div>
            </div>
            <div class="cr-review-meta">
              <span class="cr-review-date">${r.date}</span>
              <span class="cr-review-source">${r.source}</span>
            </div>
          </div>
          <div class="cr-review-title">"${r.title}"</div>
          ${r.pros ? `<div class="cr-review-section"><span class="cr-review-label" style="color:#16a34a">Pros:</span> ${r.pros}</div>` : ""}
          ${r.cons ? `<div class="cr-review-section"><span class="cr-review-label" style="color:#dc2626">Cons:</span> ${r.cons}</div>` : ""}
          ${r.tenure ? `<div class="cr-review-tenure">Tenure: ${r.tenure}</div>` : ""}
        </div>`;
      }).join("");
      html += `<div class="cr-card">
        <div class="cr-card-title">💬 Employee Reviews</div>
        ${cards}
      </div>`;
    }

    list.innerHTML = html;
  } catch (err) {
    console.error("[CompanyReviews] Fetch error:", err);
    loading.classList.add("hidden");
    list.innerHTML = '<span style="color:var(--text-muted)">Failed to load company reviews.</span>';
  }
}

// ---- Start ----

init();

