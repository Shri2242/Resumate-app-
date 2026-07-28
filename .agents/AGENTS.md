# Resumate — Architectural Guidelines & Invariants

These rules govern the architecture, API contracts, and Chrome Extension mechanisms for the Resumate platform.

---

## 1. Extension Job Extraction & Selector Resilience
- **Strict Container Scoping**: Never use generic page headers (such as `h1` or `.t-24`) as title fallback selectors on platform-specific rules (LinkedIn, Indeed, Glassdoor, etc.). All title selectors must be scoped inside the job detail pane (e.g. `.job-details-jobs-unified-top-card__job-title`).
- **Title Sanitization**: Always run `isInvalidTitle` filtering to reject list collection headers (e.g., *"Jobs where you'd be a top applicant"*, *"Recommended for you"*, *"Job search"*).
- **SPA Dynamic Detection**: Maintain active SPA observation (URL polling + click listeners on `.job-card-container`, `.jobs-search-results-list__list-item`) so that navigating between job postings updates detection instantly without full page reloads.

---

## 2. API & Authentication Architecture
- **Dual Authentication**: All `/api/*` endpoints must accept both cookie-based sessions (`aras_session`) for the web dashboard and Bearer tokens (`Authorization: Bearer <token>`) for the Chrome Extension.
- **CORS Handling**: Maintain middleware CORS headers (`Access-Control-Allow-Origin: chrome-extension://*`, `Access-Control-Allow-Credentials: true`) for all API routes and OPTIONS preflight requests.
- **Dual AI Provider Fallbacks**: Retain DeepSeek API + z-ai-web-dev-sdk orchestration with deterministic fallback functions (`fallbackExtractJob`, `fallbackAnalyzeMatch`, `fallbackTailorResume`) to prevent 0% scores or broken states during AI latency.

---

## 3. Quality & Regression Rules
- **Type Checking**: Run `npx tsc --noEmit` to verify type safety prior to finalizing changes.
- **Monorepo Synchronization**: Keep `/chrome-extension` in sync with external extension distribution files.
