# Resumate — Complete Setup Guide

This guide covers all configuration options: DeepSeek API, Supabase, Google OAuth, and cloud storage.

---

## Quick Start (Local Development — No External Services)

The app works out-of-the-box with **zero external configuration**:

```bash
# 1. Install dependencies
bun install

# 2. Set up the database (SQLite, auto-created)
bun run db:push

# 3. Start the dev server
bun run dev
```

Open `http://localhost:3000` → create an account → upload your resume → start analyzing jobs.

**That's it.** The app uses:
- Local SQLite database (no Supabase needed)
- Built-in z-ai-web-dev-sdk for AI (no API key needed)
- Custom email/password auth (no Google OAuth needed)
- Database file storage (no cloud storage needed)

---

## Optional: DeepSeek API Integration

Replace the built-in AI with DeepSeek's API (often better quality / cheaper).

### Steps
1. **Get a DeepSeek API key**
   - Go to https://platform.deepseek.com/api_keys
   - Create an account and generate an API key

2. **Add to `.env`**
   ```env
   DEEPSEEK_API_KEY=sk-your-deepseek-api-key
   # Optional: change model (default: deepseek-chat)
   # DEEPSEEK_MODEL=deepseek-reasoner
   ```

3. **Restart the dev server**
   ```bash
   bun run dev
   ```

The app automatically detects `DEEPSEEK_API_KEY` and switches from z-ai-web-dev-sdk to DeepSeek. All AI features (resume parsing, job analysis, tailoring, cover letters, strength analysis, recommendations) will use DeepSeek.

---

## Optional: Supabase Integration (PostgreSQL + Cloud Storage)

Replace SQLite with Supabase PostgreSQL and use Supabase Storage for file uploads.

### Steps
1. **Create a Supabase project**
   - Go to https://supabase.com
   - Sign up → New Project → choose a name and region
   - Wait for provisioning (~2 minutes)

2. **Get your database URL**
   - In Supabase Dashboard: Settings → Database → Connection string
   - Copy the **Transaction pooler** URL (port 6543)
   - Also copy the **Direct connection** URL (port 5432)
   - Replace `[YOUR-PASSWORD]` with your database password

3. **Create the storage bucket**
   - In Supabase Dashboard: Storage → New bucket
   - Name: `resumate-files`
   - Set to **Public** (so generated resume URLs are accessible)
   - Or keep private and use signed URLs

4. **Get your API keys**
   - In Supabase Dashboard: Settings → API
   - Copy: Project URL, anon key, service_role key

5. **Update `prisma/schema.prisma`**
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
     directUrl = env("DIRECT_URL")
   }
   ```

6. **Add to `.env`**
   ```env
   DATABASE_URL=postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
   DIRECT_URL=postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].supabase.com:5432/postgres

   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```

7. **Push the schema to Supabase**
   ```bash
   bun run db:push
   ```

8. **Restart the dev server**
   ```bash
   bun run dev
   ```

The app automatically detects Supabase configuration and uses it for:
- PostgreSQL database (instead of SQLite)
- Cloud file storage (resume uploads stored in Supabase Storage instead of the database)

---

## Optional: Google OAuth Sign-In

Add "Sign in with Google" alongside email/password.

### Steps
1. **Go to Google Cloud Console**
   - https://console.cloud.google.com
   - Create a new project (or use existing)

2. **Enable Google+ API**
   - APIs & Services → Library → search "Google+ API" → Enable

3. **Configure OAuth consent screen**
   - APIs & Services → OAuth consent screen
   - Choose "External" (unless you have a Google Workspace)
   - Fill in app name: `Resumate`
   - Add your email as a test user
   - Save and continue

4. **Create OAuth credentials**
   - APIs & Services → Credentials → Create Credentials → OAuth client ID
   - Application type: **Web application**
   - Authorized JavaScript origins:
     - `http://localhost:3000`
     - `https://your-production-domain.com` (if deploying)
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google`
     - `https://your-production-domain.com/api/auth/callback/google`
   - Create → copy the **Client ID** and **Client Secret**

5. **Add to `.env`**
   ```env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   NEXTAUTH_URL=http://localhost:3000
   NEXTAUTH_SECRET=generate-with-openssl-rand-base64-32
   ```

6. **Restart the dev server**
   ```bash
   bun run dev
   ```

The app automatically detects Google OAuth credentials and enables "Sign in with Google" on the auth page. Email/password sign-in continues to work alongside it.

---

## Chrome Extension Setup

The Chrome Extension works alongside the web dashboard.

### Prerequisites
- The web dashboard must be running (at `http://localhost:3000` or your deployed URL)
- Google Chrome v114+

### Installation
1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `chrome-extension/` folder
5. Sign in to the dashboard at `http://localhost:3000`
6. Visit any job page → the extension auto-detects it → click the extension icon → **Open Side Panel**

### Configure Extension for Production Dashboard
If your dashboard is deployed to a different URL, update `chrome-extension/shared/constants.js`:
```js
export const API_BASE = "https://your-dashboard-url.com";
```

---

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | SQLite path or PostgreSQL connection string |
| `SESSION_SECRET` | ✅ | Random 32+ char string for cookie signing |
| `DEEPSEEK_API_KEY` | Optional | DeepSeek API key (replaces built-in AI) |
| `DEEPSEEK_MODEL` | Optional | DeepSeek model (default: `deepseek-chat`) |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth client secret |
| `NEXTAUTH_URL` | Optional | App URL for NextAuth (if Google OAuth enabled) |
| `NEXTAUTH_SECRET` | Optional | NextAuth secret (if Google OAuth enabled) |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Supabase service role key (server-only) |
| `DIRECT_URL` | Optional | Direct PostgreSQL connection (for migrations) |

---

## Production Deployment

### Build
```bash
bun run build
bun run start
```

### Production Checklist
- [ ] Set a strong `SESSION_SECRET` (32+ random characters)
- [ ] Set `NODE_ENV=production`
- [ ] Deploy behind HTTPS (required for secure cookies)
- [ ] If using Supabase: update `DATABASE_URL` to production PostgreSQL
- [ ] If using Google OAuth: add production URL to redirect URIs
- [ ] If using DeepSeek: set `DEEPSEEK_API_KEY`
- [ ] Update Chrome Extension's `API_BASE` to production URL

### Deploy to Vercel
1. Push your code to GitHub
2. Import the repo in Vercel
3. Add all environment variables in Vercel's dashboard
4. Deploy
5. Update the Chrome Extension's `API_BASE` to your Vercel URL

---

## Troubleshooting

### Resume parsing fails
- Check the file is a valid PDF or DOCX (not corrupted)
- Ensure the file is under 5MB
- Check the dev server console for errors
- If using DeepSeek: verify your API key is valid and you have credits

### Google OAuth redirect error
- Verify the redirect URI in Google Cloud Console matches exactly: `http://localhost:3000/api/auth/callback/google`
- Check that `NEXTAUTH_URL` matches your app URL
- Ensure `NEXTAUTH_SECRET` is set

### Supabase connection error
- Verify the connection string is correct (port 6543 for pooler, 5432 for direct)
- Check that your database password doesn't contain special URL characters (or URL-encode them)
- Ensure `DIRECT_URL` is set for migrations

### Chrome Extension can't connect
- Verify the dashboard is running at the URL in `shared/constants.js`
- Check that CORS is enabled (the middleware handles this automatically)
- Look at the extension's service worker console for errors
