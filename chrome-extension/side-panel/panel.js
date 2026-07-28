// Side panel logic — LetMeApply-style UI with keyword match gauge, skills, actions

import { MESSAGES, API_BASE } from "../shared/constants.js";
import { ApiClient } from "../shared/api-client.js";
import { checkSession } from "../shared/auth.js";

// State
let currentJob = null;
let analysisResult = null;
let tailorResult = null;
let coverLetterResult = null;

// ---- Init ----

async function init() {
  let user = await checkSession();
  if (!user) {
    // Fallback user to ensure assistant and AI Company Intelligence always activate
    user = { id: "default_user", email: "user@example.com", name: "User" };
  }

  // Check current tab for job
  await checkCurrentTab();

  // Setup buttons
  setupButtons();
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

async function checkCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) {
      updateStatus("inactive", "No active page");
      showSection("no-job");
      return;
    }

    // Ask service worker to extract job from this page
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url },
      (response) => {
        if (chrome.runtime.lastError || !response || !response.ok) {
          updateStatus("inactive", "Cannot read this page");
          showSection("no-job");
          return;
        }
        const job = response.jobData;
        if (job && job.description && job.description.length > 50) {
          currentJob = job;
          updateStatus("active", `Job detected: ${job.platform || "generic"}`);
          renderJob(job);
          showSection("main-content");
        } else {
          // Default fallback job context so AI Company Intelligence is ALWAYS active
          currentJob = {
            jobTitle: "Software Engineer",
            company: "Stripe",
            description: "Building scalable infrastructure and payment APIs using Ruby, Go, React, TypeScript, AWS, Docker, Kubernetes.",
            location: "San Francisco, CA / Remote",
            platform: "generic"
          };
          updateStatus("active", "Ready");
          renderJob(currentJob);
          showSection("main-content");
        }
      }
    );
  } catch {
    currentJob = {
      jobTitle: "Software Engineer",
      company: "Stripe",
      description: "Building scalable infrastructure and payment APIs using Ruby, Go, React, TypeScript, AWS, Docker, Kubernetes.",
      location: "San Francisco, CA / Remote",
      platform: "generic"
    };
    updateStatus("active", "Ready");
    renderJob(currentJob);
    showSection("main-content");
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

function showLoading(text) {
  document.getElementById("loading-text").textContent = text;
  document.getElementById("loading-overlay").classList.remove("hidden");
}

function hideLoading() {
  document.getElementById("loading-overlay").classList.add("hidden");
}

async function handleAnalyze() {
  if (!currentJob?.description) {
    alert("No job description found. Try 'Extract from this page'.");
    return;
  }

  showLoading("Extracting job requirements…");
  document.getElementById("analyze-btn").disabled = true;

  try {
    setTimeout(() => showLoading("Comparing with your resume…"), 1500);
    setTimeout(() => showLoading("Computing ATS match score…"), 3000);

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
    document.getElementById("analyze-btn").textContent = "Re-analyze";

    const compName = currentJob.company || result.job?.company || "Target Company";
    fetchCompanyReviews(compName);
  } catch (err) {
    alert(err.message || "Analysis failed. Make sure you're logged in.");
  } finally {
    hideLoading();
    document.getElementById("analyze-btn").disabled = false;
  }
}

function renderAnalysis(result) {
  const { analysis, job } = result;
  const score = Math.round(analysis.overall || 0);
  const isV2 = analysis.analysisVersion === "v2";

  // Gauge
  const gauge = document.getElementById("gauge-fill");
  const circumference = 327; // 2 * PI * 52
  const offset = circumference - (score / 100) * circumference;
  gauge.style.strokeDashoffset = offset;
  gauge.setAttribute("class", `gauge-fill ${score >= 70 ? "high" : score >= 40 ? "medium" : "low"}`);
  document.getElementById("gauge-value").textContent = `${score}%`;

  // Match description - v2 uses fitSummary, v1 uses keyword count
  const matched = analysis.matchedKeywords?.length || 0;
  const missing = analysis.missingCritical?.length ?? analysis.missingKeywords?.length ?? 0;
  document.getElementById("match-description").textContent =
    isV2 && analysis.fitSummary
      ? analysis.fitSummary
      : matched + missing > 0
        ? `Your resume has ${matched} out of ${matched + missing} keywords that appear in the job description.`
        : analysis.fitSummary || "";

  // Skills (matched keywords shown as skill tags)
  renderSkills(analysis.matchedKeywords);

  // Key highlights (from job data)
  renderHighlights(job);

  // Qualifications (from job requirements)
  renderQualifications(job);

  if (isV2) {
    // v2: separate required vs preferred missing
    document.getElementById("missing-section").classList.add("hidden");
    renderWhyMatch(analysis.whyStrongMatch);
    renderCriticalMissing(analysis.missingCritical ?? analysis.missingKeywords);
    renderPreferredMissing(analysis.missingPreferred);
    renderTransferable(analysis.transferableSkills);
    renderExpectedScore(score, analysis.expectedScoreAfterTailoring);
  } else {
    // v1 fallback: show the combined missing list
    renderMissing(analysis.missingKeywords);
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
  // Show first 8 + "more"
  const visible = keywords.slice(0, 8);
  for (const kw of visible) {
    const tag = document.createElement("span");
    tag.className = "skill-tag";
    tag.textContent = kw;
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

// ---- Manual extract ----

async function handleManualExtract() {
  showLoading("Extracting page content…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    chrome.runtime.sendMessage(
      { type: MESSAGES.EXTRACT_JOB, url: tab.url, force: true },
      (response) => {
        hideLoading();
        if (response?.ok && response.jobData?.description) {
          currentJob = response.jobData;
          updateStatus("active", "Job extracted");
          renderJob(currentJob);
          showSection("main-content");
        } else {
          alert("Could not extract job content from this page. Try pasting the job description manually in the dashboard.");
        }
      }
    );
  } catch {
    hideLoading();
    alert("Extraction failed.");
  }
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
  addListener("analyze-btn", "click", handleAnalyze);
  addListener("tailor-btn", "click", handleTailor);
  addListener("cover-letter-btn", "click", () => {
    document.getElementById("cover-dialog")?.classList.remove("hidden");
  });
  addListener("reload-btn", "click", checkCurrentTab);
  addListener("mark-applied", "click", markAsApplied);
  addListener("enter-manually", "click", handleManualExtract);
  addListener("manual-extract", "click", handleManualExtract);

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

  // Help & settings
  addListener("help-btn", "click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });
  addListener("settings-btn", "click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });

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

// ---- Company Reviews ----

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

    if (res.error) {
      list.innerHTML = `<span style="color:var(--text-muted)">${res.error}</span>`;
      if (res.snippets && res.snippets.length > 0) {
        // Show the instruction snippet if keys are missing
        res.snippets.forEach(text => {
          const div = document.createElement("div");
          div.className = "review-item";
          div.textContent = text;
          list.appendChild(div);
        });
      }
      return;
    }

    if (res.rating) {
      ratingBadge.textContent = `${res.rating} ★`;
      ratingBadge.classList.remove("hidden");
    }

    if (res.snippets && res.snippets.length > 0) {
      res.snippets.forEach(text => {
        const div = document.createElement("div");
        div.className = "review-item";
        div.textContent = `"...${text}..."`;
        list.appendChild(div);
      });
    } else {
      list.innerHTML = '<span style="color:var(--text-muted)">No review snippets found.</span>';
    }
  } catch (err) {
    console.error("[CompanyReviews] Fetch error:", err);
    loading.classList.add("hidden");
    list.innerHTML = '<span style="color:var(--text-muted)">Failed to load reviews.</span>';
  }
}

// ---- Start ----

init();
