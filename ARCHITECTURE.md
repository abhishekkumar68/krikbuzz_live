# Architecture — Krikbuzz Live

```mermaid
flowchart LR
  subgraph Client["React + Vite + Tailwind (PWA)"]
    UI["ScoreHero / BallFeed / Predict / Chat / Ask"]
    WSClient["Reconnecting WS (backoff + jitter, seq dedup)"]
  end

  subgraph Server["Single-Origin Express + ws Service"]
    API["REST API (/api/*)"]
    Hub["RealtimeHub (/ws)"]
    Sim["MatchSimulator (2.5s loop, atomic $inc seq)"]
    AI["AI Layer (Commentary cache + RPM cap, Ask intent router, Moderation)"]
  end

  DB[("MongoDB Atlas\n(Mongoose + Unique + 24h TTL)")]
  LLM["Groq LLM API\n(optional / graceful fallback)"]

  UI -->|HTTPS REST + Bearer JWT| API
  WSClient <-->|WSS /ws?matchId&since| Hub
  Sim -->|1. Atomic $inc seq + Save Ball| DB
  Sim -->|2. Broadcast after commit| Hub
  Sim -.->|3. Async non-blocking| AI
  AI -.->|Commentary / Intent / Moderation| LLM
  AI -->|Cache / Chat / Stats| DB
  API <--> DB
  Hub -->|Replay seq > since| DB
```

## Data Model (MongoDB Atlas + Mongoose)

- **`User`**: `{ email (unique lowercase), name, passwordHash (bcrypt), role ("fan" | "admin"), createdAt }`
- **`Match`**: `{ _id ("demo"), title, teamA/B, venue, currentLoop, currentInnings, currentSeq (atomic $inc counter), scriptIndex, isPaused, pausedAt }`
- **`Ball`**: `{ matchId, seq, loop, innings, over, ballInOver, striker, nonStriker, bowler, runsOffBat, extrasType, extrasRuns, wicketKind, playerOut, legal, totalRuns, wickets, oversText, runRate, target, inningsEnded, matchEnded, createdAt }`
  - Unique compound index: `{ matchId: 1, seq: 1 }`
  - Query index: `{ matchId: 1, loop: 1, innings: 1, over: 1 }`
  - **TTL index:** `{ createdAt: 1 }` with `expireAfterSeconds: 86400` (~24 hours)
- **`Prediction`**: `{ userId, matchId, loop, innings, over, bucket ("0-5" | "6-10" | "11+"), points, actualRuns, scoredAt, createdAt }`
  - Unique compound index: `{ userId: 1, matchId: 1, loop: 1, innings: 1, over: 1 }`
- **`ChatMessage`**: `{ matchId, userId, userName, text (max 300), createdAt }`
- **`CommentaryCache`**: `{ factHash (unique SHA-256), text, source ("llm" | "template"), createdAt }`

---

## Walkthrough Answers

### (a) How a reconnecting fan gets missed balls (no gaps, no duplicates)
1. The client tracks the highest `seq` it has rendered and keeps a `seenSeqs` set. On disconnect, it reconnects with **exponential backoff + random jitter** to `/ws?matchId=demo&since=<lastSeq>`.
2. On the server (`server/src/realtime/hub.ts`), when the socket connects:
   - **Step 1:** It immediately registers the socket in the match room with `replaying = true`. Any live balls published while the DB query is running are appended to `client.buffer` instead of being sent out of order.
   - **Step 2:** It queries MongoDB for `{ matchId, seq: { $gt: since } }` sorted ascending by `seq`, sends each ball in order, and advances `client.lastSentSeq`.
   - **Step 3:** It flushes `client.buffer`, **skipping any ball whose `seq <= client.lastSentSeq`** (eliminating overlap duplicates).
   - **Step 4:** It sets `replaying = false` and streams subsequent live balls directly.
3. Without `since`, the hub sends only a current score `snapshot` and then live balls.

### (b) How the AI is stopped from inventing stats
- **Commentary (`server/src/ai/commentary.ts` + `guardrails.ts`):**
  - The prompt receives ONLY the single ball's structured JSON facts.
  - Before accepting/caching AI text, `validateCommentaryOutput` extracts every literal number and checks it against the ball's allowed numbers, and rejects mentions of any match player not involved in that delivery.
  - On any failure, timeout, RPM cap, or missing key, the server emits a deterministic grounded template sentence.
- **Ask the match (`server/src/ai/ask.ts`):**
  - The LLM **never writes or recalls statistics**. It only maps the question to one of 11 fixed JSON intents (`top_scorer`, `batter_stats`, `bowler_stats`, `most_wickets`, `score`, `run_rate`, `required_rate`, `partnership`, `last_over`, `fours_and_sixes`, `fall_of_wickets`) or `refuse`.
  - The server runs the calculation on stored `Ball` documents for the current loop/innings and formats the final answer from a template with the real computed numbers.
  - Prompt injections, predictions, opinions, unknown players, and out-of-scope questions return a polite refusal.

### (c) What breaks first at 100,000 fans — and the fix
1. **Single-instance socket & memory limit:** One Node.js process hits file descriptor, RAM, and event-loop limits well before 100k concurrent WebSockets.
   - *Fix:* Run multiple stateless WebSocket hub pods behind a load balancer, connected through a **Redis Pub/Sub** backplane (so a single simulator/leader publishes once and every hub fans out to its local sockets).
2. **Fan-out CPU & bandwidth:** Serializing `JSON.stringify(ball)` 100,000 times per ball burns CPU.
   - *Fix:* Serialize the payload once per ball per hub and send the pre-built UTF-8 `Buffer`, keeping backpressure drops for lagging sockets.
3. **DB replay stampede after a blip:** If 100k fans drop and reconnect at the exact same second, querying MongoDB for `seq > since` simultaneously overwhelms the DB.
   - *Fix:* Keep the last ~500 balls cached in an **in-memory ring buffer** (or Redis Stream) on each hub so 99% of short reconnects replay without touching MongoDB, paired with **jittered exponential backoff** on the client.
4. **LLM rate limits & latency:** Generating AI commentary per fan or per ball exceeds free/paid RPM caps.
   - *Fix:* Generate **once per ball** off the critical path, cache by SHA-256 hash of ball facts, enforce an RPM cap, and fall back instantly to deterministic templates.
