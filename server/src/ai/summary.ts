import type { BallEvent } from '../../../shared/src/types.js';
import { computeInningsScorecard } from '../engine/cricket.js';
import { extractNumbers } from './guardrails.js';
import { defaultLlmProvider, type LlmProvider } from './provider.js';

export interface InningsHighlights {
  matchId: string;
  loop: number;
  innings: number;
  highlights: [string, string, string];
  source: 'llm' | 'template';
}

/**
 * Builds exactly 3 deterministic highlights strictly from computed innings statistics.
 */
export function buildTemplateInningsSummary(balls: BallEvent[]): [string, string, string] {
  const card = computeInningsScorecard(balls);
  if (!card) {
    return [
      'No deliveries recorded for this innings.',
      'Batting statistics are unavailable.',
      'Bowling statistics are unavailable.'
    ];
  }

  const topBatter = [...card.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...card.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

  const h1 = `${card.battingTeam} posted ${card.score.runs}/${card.score.wickets} in ${card.score.overs} overs (CRR ${card.score.runRate.toFixed(2)}).`;
  const h2 = topBatter
    ? `Top scorer: ${topBatter.name} made ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    : 'No batter scored runs in this innings.';
  const h3 =
    topBowler && topBowler.wickets > 0
      ? `Pick of the bowlers: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (Econ ${topBowler.economy.toFixed(2)}).`
      : `Extras conceded totalled ${card.extras.total} with no wickets credited to bowlers.`;

  return [h1, h2, h3];
}

/**
 * G2: Generates an innings summary with EXACTLY 3 highlights from computed stats,
 * rejecting any AI output that invents numbers not present in the computed facts.
 */
export async function generateInningsSummary(
  balls: BallEvent[],
  provider: LlmProvider = defaultLlmProvider
): Promise<InningsHighlights> {
  const last = balls[balls.length - 1];
  const template = buildTemplateInningsSummary(balls);
  const base = {
    matchId: last?.matchId ?? 'demo',
    loop: last?.loop ?? 1,
    innings: last?.innings ?? 1
  };

  if (!provider.isConfigured || balls.length === 0) {
    return { ...base, highlights: template, source: 'template' };
  }

  const card = computeInningsScorecard(balls);
  if (!card) return { ...base, highlights: template, source: 'template' };

  const topBatter = [...card.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...card.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const facts = JSON.stringify({
    battingTeam: card.battingTeam,
    runs: card.score.runs,
    wickets: card.score.wickets,
    overs: card.score.overs,
    runRate: card.score.runRate,
    topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
    topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runs, overs: topBowler.overs } : null,
    extras: card.extras.total
  });

  const allowedNums = new Set(extractNumbers(facts));

  try {
    const raw = await provider.complete(
      [
        {
          role: 'system',
          content:
            'Summarize the cricket innings JSON into JSON ONLY: {"highlights": ["line 1", "line 2", "line 3"]}. Exactly 3 concise single-line highlights. Never invent any number not in the JSON.'
        },
        { role: 'user', content: facts }
      ],
      { json: true, maxTokens: 160, temperature: 0.2 }
    );

    const parsed = JSON.parse(raw) as { highlights?: unknown };
    if (
      !Array.isArray(parsed.highlights) ||
      parsed.highlights.length !== 3 ||
      !parsed.highlights.every((x) => typeof x === 'string' && x.trim().length > 0 && x.length < 180)
    ) {
      return { ...base, highlights: template, source: 'template' };
    }

    const lines = parsed.highlights.map((x) => x.trim()) as [string, string, string];
    for (const line of lines) {
      for (const n of extractNumbers(line)) {
        if (!allowedNums.has(n)) {
          return { ...base, highlights: template, source: 'template' };
        }
      }
    }
    return { ...base, highlights: lines, source: 'llm' };
  } catch {
    return { ...base, highlights: template, source: 'template' };
  }
}
