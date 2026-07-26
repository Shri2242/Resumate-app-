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
  const user = await checkSession();
  if (!user) {
    showSection("auth-gate");
    return;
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
        if (job && job.detected && job.description && job.description.length > 100) {
          currentJob = job;
          updateStatus("active", `Job detected: ${job.platform || "generic"}`);
          renderJob(job);
          showSection("main-content");
        } else {
          updateStatus("inactive", "No job detected on this page");
          showSection("no-job");
        }
      }
    );
  } catch {
    updateStatus("inactive", "Unable to check page");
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
  document.getElementById("job-company").textContent = job.company || "";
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

  // Gauge
  const gauge = document.getElementById("gauge-fill");
  const circumference = 327; // 2 * PI * 52
  const offset = circumference - (score / 100) * circumference;
  gauge.style.strokeDashoffset = offset;
  gauge.setAttribute("class", `gauge-fill ${score >= 70 ? "high" : score >= 40 ? "medium" : "low"}`);
  document.getElementById("gauge-value").textContent = `${score}%`;

  // Match description
  const matched = analysis.matchedKeywords?.length || 0;
  const missing = analysis.missingKeywords?.length || 0;
  const total = matched + missing;
  document.getElementById("match-description").textContent =
    total > 0
      ? `Your resume has ${matched} out of ${total} keywords that appear in the job description.`
      : analysis.fitSummary || "";

  // Skills (matched keywords shown as skill tags)
  renderSkills(analysis.matchedKeywords);

  // Key highlights (from job data)
  renderHighlights(job);

  // Qualifications (from job requirements)
  renderQualifications(job);

  // Missing keywords
  renderMissing(analysis.missingKeywords);

  // Suggestions
  renderSuggestions(analysis.suggestions);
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

function setupButtons() {
  document.getElementById("analyze-btn").addEventListener("click", handleAnalyze);
  document.getElementById("tailor-btn").addEventListener("click", handleTailor);
  document.getElementById("cover-letter-btn").addEventListener("click", () => {
    document.getElementById("cover-dialog").classList.remove("hidden");
  });
  document.getElementById("reload-btn").addEventListener("click", checkCurrentTab);
  document.getElementById("mark-applied").addEventListener("click", markAsApplied);
  document.getElementById("enter-manually").addEventListener("click", handleManualExtract);
  document.getElementById("manual-extract").addEventListener("click", handleManualExtract);

  // Dialogs
  document.getElementById("tailor-close").addEventListener("click", () => {
    document.getElementById("tailor-dialog").classList.add("hidden");
  });
  document.getElementById("cover-close").addEventListener("click", () => {
    document.getElementById("cover-dialog").classList.add("hidden");
  });
  document.getElementById("export-docx").addEventListener("click", exportDocx);
  document.getElementById("regenerate-tailor").addEventListener("click", handleTailor);

  // Cover letter
  document.getElementById("generate-cl").addEventListener("click", handleGenerateCL);
  document.getElementById("cl-copy").addEventListener("click", copyCoverLetter);
  document.getElementById("cl-download").addEventListener("click", downloadCoverLetter);
  document.getElementById("cl-text").addEventListener("input", updateWordCount);

  // Help & settings
  document.getElementById("help-btn").addEventListener("click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });
  document.getElementById("settings-btn").addEventListener("click", () => {
    chrome.tabs.create({ url: `${API_BASE}/` });
  });

  // Retry auth
  document.getElementById("retry-auth").addEventListener("click", () => window.location.reload());
}

// ---- Start ----

init();
