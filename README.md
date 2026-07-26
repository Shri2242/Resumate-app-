# Resumate App 🚀

**Resumate** is an AI-powered resume builder, job match analyzer, and cover letter generator accompanied by a browser extension for seamless job application assistance.

---

## 📁 Repository Structure

```
├── src/                    # Next.js Web App Source Code
│   ├── app/                # App router pages & API endpoints
│   ├── components/         # React UI components
│   ├── lib/                # AI integration, database & helpers
│   └── types/              # TypeScript definitions
├── chrome-extension/       # Chrome Extension Source Code
│   ├── side-panel/         # Extension side panel UI
│   ├── content-scripts/    # Web scraper & content integration scripts
│   ├── service-worker.js   # Background service worker
│   └── manifest.json       # Chrome extension manifest V3
├── prisma/                 # Database schemas & migrations
├── public/                 # Static assets
├── SETUP.md                # Comprehensive setup guide
├── .env.example            # Environment variables template
└── README.md               # Project overview & documentation
```

---

## ✨ Features

- **AI Resume Builder & Tailoring**: Automatically customize resume sections to match job descriptions.
- **Match Analysis**: Get detailed compatibility scores and recommendations for job postings.
- **Cover Letter Generation**: Create tailored cover letters based on your profile and target positions.
- **Chrome Extension**: Extract job postings directly from job boards into your Resumate workflow.
- **Local & Cloud Storage**: Supports local SQLite database or cloud Supabase PostgreSQL setup.

---

## 🚀 Getting Started

### 1. Web Application Setup

1. **Clone the repository**:
   ```bash
   git clone git@github.com:Shri2242/Resumate-app-.git
   cd Resumate-app-
   ```

2. **Install dependencies**:
   ```bash
   npm install
   # or
   bun install
   ```

3. **Configure Environment Variables**:
   Copy `.env.example` to `.env` and fill in your configuration:
   ```bash
   cp .env.example .env
   ```

4. **Initialize Database**:
   ```bash
   npx prisma db push
   # or
   bun run db:push
   ```

5. **Run Development Server**:
   ```bash
   npm run dev
   # or
   bun run dev
   ```
   Open `http://localhost:3000` in your browser.

---

### 2. Chrome Extension Installation

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle in the top right corner).
3. Click **Load unpacked**.
4. Select the `chrome-extension/` directory from this repository.

---

## 📄 License

This project is open-source and available under the [MIT License](LICENSE).
