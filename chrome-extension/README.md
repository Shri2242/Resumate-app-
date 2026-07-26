# Resumate — Chrome Extension

A Manifest V3 Chrome Extension that works alongside the **Resumate Web Dashboard** to detect job postings on supported platforms, analyze them for ATS match, tailor your resume, and generate cover letters — all without leaving the job page.

## ✨ Features

- **Auto-detects jobs** on LinkedIn, Greenhouse, Lever, Ashby, and Workday
- **Extracts job descriptions** automatically from the page DOM
- **Instant ATS match analysis** — score, category breakdown, keyword gaps, suggestions
- **AI resume tailoring** — generates a tailored resume using only your factual data
- **Cover letter generation** — 4 templates, 3 tones, 3 lengths
- **DOCX export** — download ATS-friendly Word documents
- **Side panel workspace** — full assistant alongside the job page
- **Popup quick stats** — applications, avg score, deadlines at a glance
- **Auth sync** — shares your session with the web dashboard

## 📦 Installation

### Prerequisites
1. The **Resumate web dashboard** must be running at `http://localhost:3000` (or update `API_BASE` in `shared/constants.js` to your deployed URL)
2. Google Chrome (v114+ for Side Panel API support)

### Steps

1. **Download the extension files**
   ```
   chrome-extension/
   ├── manifest.json
   ├── service-worker.js
   ├── content-scripts/
   │   └── detector.js
   ├── side-panel/
   │   ├── panel.html
   │   ├── panel.css
   │   └── panel.js
   ├── popup/
   │   ├── popup.html
   │   ├── popup.css
   │   └── popup.js
   ├── shared/
   │   ├── constants.js
   │   ├── auth.js
   │   └── api-client.js
   └── assets/
       └── icons/
   ```

2. **Open Chrome extensions page**
   - Navigate to `chrome://extensions`
   - Or: Menu (⋮) → Extensions → Manage Extensions

3. **Enable Developer Mode**
   - Toggle the "Developer mode" switch in the top-right corner

4. **Load the extension**
   - Click "Load unpacked"
   - Select the `chrome-extension/` folder

5. **Pin the extension** (recommended)
   - Click the puzzle piece icon in Chrome's toolbar
   - Pin "Resumate" for easy access

6. **Sign in to the dashboard**
   - Open `http://localhost:3000` in a tab
   - Create an account or sign in
   - Complete onboarding (upload your resume)
   - The extension shares this session automatically

## 🚀 Usage

### Automatic Detection
1. Navigate to a supported job page:
   - [LinkedIn Jobs](https://linkedin.com/jobs)
   - [Greenhouse](https://boards.greenhouse.io)
   - [Lever](https://jobs.lever.co)
   - [Ashby](https://jobs.ashbyhq.com)
   - [Workday](https://*.myworkdayjobs.com)
2. The extension badge shows "JOB" when a posting is detected
3. Click the extension icon → popup shows job status
4. Click "Open Side Panel" → the assistant opens alongside the page

### Side Panel Workflow
1. **Analysis tab**: The job description auto-fills. Click "Analyze Job" to get your ATS match score
2. **Tailor tab**: Click "Generate Tailored Resume" — AI creates a tailored version with change highlights
3. **Cover Letter tab**: Choose template/tone/length → "Generate Cover Letter" → edit → copy/download
4. **Export tab**: Download your tailored resume (DOCX) and cover letter (TXT)

### Popup
- Shows current page detection status (green dot = job detected)
- Quick stats: applications count, avg match score, upcoming deadlines
- "Open Dashboard" button for full web app access

## ⚙️ Configuration

### Change the API base URL
If you deploy the dashboard to a different URL, update `shared/constants.js`:
```js
export const API_BASE = "https://your-dashboard-url.com";
```

Also update `host_permissions` in `manifest.json`:
```json
"host_permissions": [
  "https://your-dashboard-url.com/*",
  ...
]
```

### Supported platforms
The extension detects jobs on these URL patterns (defined in `shared/constants.js`):
- `linkedin.com/jobs/*`
- `boards.greenhouse.io/*`
- `jobs.lever.co/*`
- `jobs.ashbyhq.com/*`
- `*.myworkdayjobs.com/*`

## 🔧 How It Works

### Architecture
```
┌─────────────────────────────────────────┐
│ Chrome Browser                          │
│                                         │
│  ┌──────────┐  ┌──────────────────────┐ │
│  │ Popup    │  │ Side Panel           │ │
│  │ (status) │  │ (analysis, tailor,   │ │
│  └────┬─────┘  │  cover letter, export)│ │
│       │        └──────────┬───────────┘ │
│       │                   │             │
│  ┌────▼───────────────────▼───────────┐ │
│  │ Service Worker (background)        │ │
│  │ - Message routing                  │ │
│  │ - API calls to dashboard           │ │
│  │ - Badge management                 │ │
│  └────────────────┬──────────────────┘ │
│                   │                     │
│  ┌────────────────▼──────────────────┐ │
│  │ Content Script (detector.js)      │ │
│  │ - Runs on supported job pages     │ │
│  │ - Detects job postings via DOM    │ │
│  └───────────────────────────────────┘ │
└─────────────────────────────────────────┘
              │
              │ HTTP (credentials: include)
              ▼
┌─────────────────────────────────────────┐
│ Resumate Web Dashboard (localhost:3000) │
│ - /api/analysis/match                   │
│ - /api/tailor/resume                    │
│ - /api/tailor/cover-letter              │
│ - /api/export/docx                      │
└─────────────────────────────────────────┘
```

### Auth Sharing
The extension and dashboard share the same session via httpOnly cookies. When you log in to the dashboard at `localhost:3000`, the extension's `credentials: "include"` fetch calls automatically send the session cookie. No separate login is needed.

## 🐛 Troubleshooting

### "Sign in required" even after logging in
- Make sure you're logged in at the exact URL in `API_BASE` (default: `http://localhost:3000`)
- Check that the dashboard is running
- Try reloading the extension at `chrome://extensions`
- Click "I've signed in" in the popup to retry

### Job not detected
- Make sure you're on a supported platform (see above)
- The page must be a job posting (not a job listing/search page)
- Try refreshing the page — detection runs on page load
- Check the popup for status messages

### Side panel won't open
- Ensure Chrome v114+ (Side Panel API)
- Try clicking the extension icon, then "Open Side Panel"
- Check `chrome://extensions` for errors

### API errors
- Verify the dashboard is running
- Check `API_BASE` in `shared/constants.js` matches your dashboard URL
- Look at the service worker console for errors (chrome://extensions → "Service worker" link)

## 📝 Files Overview

| File | Purpose |
|------|---------|
| `manifest.json` | Extension manifest (V3) — permissions, scripts, icons |
| `service-worker.js` | Background service worker — message routing, API calls |
| `content-scripts/detector.js` | Content script — detects job pages via DOM selectors |
| `side-panel/panel.html` | Side panel UI — 4 tabs (Analysis, Tailor, Cover Letter, Export) |
| `side-panel/panel.css` | Side panel styles — dark theme matching dashboard |
| `side-panel/panel.js` | Side panel logic — API calls, rendering, state management |
| `popup/popup.html` | Popup UI — status, auth, quick stats |
| `popup/popup.css` | Popup styles |
| `popup/popup.js` | Popup logic — tab detection, auth check, stats |
| `shared/constants.js` | Platform configs, API base URL, message types |
| `shared/auth.js` | Auth utilities — session check, login, logout |
| `shared/api-client.js` | API wrapper — all backend endpoints |

## 🔒 Permissions Explained

| Permission | Why it's needed |
|-----------|-----------------|
| `sidePanel` | Show the assistant side panel |
| `storage` | Store auth token and user preferences |
| `activeTab` | Access the current tab's URL and content |
| `scripting` | Inject the job extractor script |
| `tabs` | Query active tab info |
| `cookies` | Share session with the dashboard |
| `host_permissions` | Access to job sites + dashboard API |

## 📄 License

This extension is part of the Resumate AI Resume & Job Application Assistant project.
