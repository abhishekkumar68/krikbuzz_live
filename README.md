# Krikbuzz Live

Real-time T20 cricket match centre with AI commentary, over predictions, live leaderboard, moderated fan chat, and grounded **Ask the match** Q&A.

- **Live URL:** `https://krikbuzz-live-q312.onrender.com`
- **Stack:** TypeScript • React + Vite + Tailwind • Node + Express + `ws` • MongoDB Atlas (Mongoose) • Zod • Vitest + Supertest • Google Gemini (behind `LLMProvider` interface)

## Features
- **M1 Auth & Roles:** Signup/login with bcrypt, JWT Bearer auth, unique lowercase email, login rate limit, server-side DB role check (`fan` vs `admin`).
- **M2 Live Feed & Simulator:** Always-live T20 `demo` match (ball every `2.5s`), 4 seeded deterministic scripts rotating forever, atomic `$inc` sequence counter (`seq` never resets), full extras & strike-rotation rules, 24h MongoDB TTL pruning.
- **M3 Realtime WebSocket Hub:** Single-origin `/ws?matchId=<id>&since=<seq>` with buffered replay (zero gaps/duplicates), ping/pong heartbeat, backpressure termination, client exponential backoff + jitter.
- **M4 Predictions & Leaderboard:** Next-over runs bucket (`0-5`, `6-10`, `11+`), transactional lock check on first delivery (legal or not), DB unique constraint (`409` on duplicate/locked), exact-once `10 / 3 / 0` scoring, live WS leaderboard.
- **M5 Fan Chat:** Realtime per match, max **300** chars, plain text only, sliding-window rate limit (**5 msgs / 10s**, `429` on 6th), EN/HI/Hinglish blocklist + LLM classifier (`422` on abuse).
- **M6 AI:** Non-blocking commentary cached by SHA-256 hash of ball facts with RPM cap, number/player-name guardrails, and template fallback; **Ask the match** maps questions to fixed JSON intents (with keyword fallback) and computes stats strictly from stored balls.
- **M7 Product Quality:** Mobile-first from 360px, midnight stadium palette, `design/logo/` assets verbatim, `aria-live="polite"` scoreboard, loading/empty/error/reconnecting/403 states.
- **Voice Ask & PWA:** Web Speech API voice input with typed fallback, installable PWA manifest & offline-scorecard service worker (`client/public/sw.js`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from `.env.example` and fill in `MONGODB_URI` (MongoDB Atlas connection string), `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `LLM_API_KEY` (Groq).
3. Seed the admin user and `demo` match:
   ```bash
   npm run db:seed
   ```
4. Build and start the single deployable service:
   ```bash
   npm run build
   npm start
   ```
   *(Or run `npm run dev` and `npm run dev:client` in two terminals for HMR.)*

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `PORT` | HTTP/WS port | `3000` |
| `MONGODB_URI` | MongoDB Atlas connection string | *(required)* |
| `JWT_SECRET` | Signing secret (16+ chars) | *(required)* |
| `JWT_EXPIRES_IN` | Token expiry | `7d` |
| `ADMIN_EMAIL` | Seeded admin email | `admin@krikbuzz.live` |
| `ADMIN_PASSWORD` | Seeded admin password | *(required)* |
| `ADMIN_NAME` | Seeded admin display name | `Match Admin` |
| `SIMULATOR_INTERVAL_MS` | Delay between demo deliveries | `2500` |
| `SIMULATOR_AUTO_START` | Auto-start `demo` on boot | `true` |
| `LLM_API_KEY` | Gemini API key (optional; falls back cleanly) | `""` |
| `LLM_MODEL` | LLM model name | `gemini-2.5-flash` |
| `LLM_BASE_URL` | OpenAI-compatible API base URL | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `LLM_RPM_CAP` | Max commentary LLM calls/minute | `10` |
| `LLM_TIMEOUT_MS` | LLM request timeout in ms | `5000` |

## Tests & Load Verification

```bash
# Unit tests (no DB required)
npx vitest run tests/unit/

# Full suite including DB-backed contract tests (requires MONGODB_URI in .env)
npm test

# 50-client WebSocket fan-out + reconnect replay check
npm run load -- http://localhost:3000
npm run load -- https://your-app.onrender.com
```

## Using Admin Controls
Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the app header → click **Admin**. You can **Step 1 ball**, **Start loop**, **Pause (auto-resumes within 60s)**, or **Next script loop** (keeps `seq` strictly monotonic). Non-admin users receive HTTP `403`.

## Render + MongoDB Atlas Deployment

1. **MongoDB Atlas (Free M0):**
   - Create an M0 cluster on https://cloud.mongodb.com.
   - Create a database user with read/write privileges and URL-encode any special characters in the password.
   - Under **Network Access**, allow `0.0.0.0/0` so Render can connect.
   - Copy the Node.js driver connection string (`mongodb+srv://...`) into `MONGODB_URI`.
2. **Render Web Service:**
   - Push this repo to GitHub (ensure `.env` is ignored).
   - On https://render.com, click **New → Blueprint** (uses `render.yaml`) or **New → Web Service**:
     - Build Command: `npm ci && npm run build`
     - Start Command: `npm start`
     - Health Check Path: `/api/health`
   - Add env vars: `MONGODB_URI`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `LLM_API_KEY` (`JWT_SECRET` auto-generates in `render.yaml`).
3. **Prevent Free-Tier Sleep (Uptime Monitor):**
   - Create a free monitor on UptimeRobot or cron-job.org hitting `https://<your-service>.onrender.com/api/health` every **5 minutes**.

## Assumptions
- Single-instance Render free tier runs the simulator on boot; if scaling horizontally with `docker-compose.yml`, only `app-1` sets `SIMULATOR_AUTO_START=true`.
- When `LLM_API_KEY` is blank or rate-limited, commentary uses grounded templates, moderation falls back to the EN/HI/Hinglish blocklist, and Ask the match uses the keyword intent matcher.
