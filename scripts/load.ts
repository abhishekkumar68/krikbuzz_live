import WebSocket from 'ws';

/**
 * Load & replay verification script:
 *   npm run load -- <url>
 *
 * Example:
 *   npm run load -- https://your-app.onrender.com
 *   npm run load -- http://localhost:3000
 *
 * Connects 50 WebSocket clients to `demo`, records delivery delays across live balls,
 * asserts zero gaps and zero duplicates, then disconnects 10 clients for 2+ balls,
 * reconnects them with `since=<lastSeq>`, and asserts lossless ordered replay.
 */

const rawTarget = process.argv[2] || 'http://localhost:3000';
const baseUrl = rawTarget.replace(/\/+$/, '');
const wsBase = baseUrl.replace(/^http/i, 'ws');
const CLIENT_COUNT = 50;
const RECONNECT_COUNT = 10;
const TARGET_LIVE_BALLS = 4;

interface ClientRecord {
  id: number;
  ws: WebSocket;
  seqs: number[];
  delaysMs: number[];
}

function connectClient(id: number, since?: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const query = since !== undefined ? `matchId=demo&since=${since}` : 'matchId=demo';
    const ws = new WebSocket(`${wsBase}/ws?${query}`);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Client ${id} timed out connecting`));
    }, 15_000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function main() {
  console.log(`Connecting ${CLIENT_COUNT} WS clients to ${wsBase}/ws?matchId=demo ...`);

  // Track first receipt time per seq to measure fan-out spread independently of clock skew
  const firstSeenBySeq = new Map<number, number>();
  const clients: ClientRecord[] = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, async (_, i) => {
      const ws = await connectClient(i);
      const rec: ClientRecord = { id: i, ws, seqs: [], delaysMs: [] };
      ws.on('message', (data) => {
        const msg = JSON.parse(String(data)) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          const now = Date.now();
          if (!firstSeenBySeq.has(msg.seq)) {
            firstSeenBySeq.set(msg.seq, now);
          }
          rec.delaysMs.push(now - firstSeenBySeq.get(msg.seq)!);
          rec.seqs.push(msg.seq);
        }
      });
      clients.push(rec);
    })
  );

  console.log(`All ${CLIENT_COUNT} clients connected. Waiting for ${TARGET_LIVE_BALLS} live balls...`);

  await new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const check = setInterval(() => {
      const minReceived = Math.min(...clients.map((c) => c.seqs.length));
      if (minReceived >= TARGET_LIVE_BALLS) {
        clearInterval(check);
        resolve();
      } else if (Date.now() - start > 60_000) {
        clearInterval(check);
        reject(new Error(`Timed out waiting for live balls (min received: ${minReceived})`));
      }
    }, 250);
  });

  // Verify no missing or duplicate seq on live phase
  const allDelays: number[] = [];
  for (const c of clients) {
    const unique = new Set(c.seqs);
    if (unique.size !== c.seqs.length) {
      throw new Error(`Client ${c.id} received duplicate seq values: ${c.seqs.join(',')}`);
    }
    for (let i = 1; i < c.seqs.length; i++) {
      if (c.seqs[i] !== c.seqs[i - 1] + 1) {
        throw new Error(`Client ${c.id} has gap in seq: ${c.seqs[i - 1]} -> ${c.seqs[i]}`);
      }
    }
    allDelays.push(...c.delaysMs);
  }

  const p95 = percentile(allDelays, 95);
  const max = Math.max(...allDelays);
  console.log(`Live fan-out OK! Clients=${CLIENT_COUNT} | p95 delay=${p95}ms | max delay=${max}ms`);
  if (max > 1000) {
    throw new Error(`Max fan-out delay ${max}ms exceeded 1000ms SLA`);
  }

  // Phase 2: Disconnect 10 clients, wait for 2 more balls on remaining clients, reconnect & verify replay
  const disconnected = clients.slice(0, RECONNECT_COUNT);
  const staying = clients.slice(RECONNECT_COUNT);
  const sinceByClient = new Map<number, number>();

  for (const c of disconnected) {
    sinceByClient.set(c.id, c.seqs[c.seqs.length - 1]);
    c.ws.close();
  }

  const baseSeq = Math.max(...sinceByClient.values());
  const targetSeq = baseSeq + 2;
  console.log(`Disconnected ${RECONNECT_COUNT} clients at seq=${baseSeq}. Waiting until seq>=${targetSeq}...`);

  await new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const check = setInterval(() => {
      const seen = staying.every((c) => c.seqs.some((s) => s >= targetSeq));
      if (seen) {
        clearInterval(check);
        resolve();
      } else if (Date.now() - start > 30_000) {
        clearInterval(check);
        reject(new Error('Timed out waiting for balls while clients were disconnected'));
      }
    }, 250);
  });

  // Reconnect with since=<lastSeq> and verify every missed seq arrives in exact order without duplicates
  await Promise.all(
    disconnected.map(async (c) => {
      const since = sinceByClient.get(c.id)!;
      const replayed: number[] = [];
      const ws = await connectClient(c.id, since);
      c.ws = ws;

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Client ${c.id} replay timed out (got ${replayed.join(',')})`));
        }, 15_000);

        ws.on('message', (data) => {
          const msg = JSON.parse(String(data)) as { type: string; seq?: number };
          if (msg.type === 'ball' && typeof msg.seq === 'number') {
            replayed.push(msg.seq);
            if (msg.seq >= targetSeq) {
              clearTimeout(timer);
              resolve();
            }
          }
        });
      });

      const expected: number[] = [];
      for (let s = since + 1; s <= targetSeq; s++) expected.push(s);

      const gotPrefix = replayed.slice(0, expected.length);
      if (JSON.stringify(gotPrefix) !== JSON.stringify(expected)) {
        throw new Error(
          `Client ${c.id} replay mismatch! expected=${expected.join(',')} got=${replayed.join(',')}`
        );
      }
      if (new Set(replayed).size !== replayed.length) {
        throw new Error(`Client ${c.id} received duplicate seq on replay: ${replayed.join(',')}`);
      }
    })
  );

  console.log(`Replay OK! All ${RECONNECT_COUNT} reconnected clients received exact missed seqs without gaps or duplicates.`);

  for (const c of clients) {
    c.ws.close();
  }
}

main().catch((err) => {
  console.error('LOAD TEST FAILED:', err);
  process.exit(1);
});
