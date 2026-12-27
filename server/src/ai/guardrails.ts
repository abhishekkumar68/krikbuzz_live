import type { BallEvent } from '../../../shared/src/types.js';

/**
 * Extracts all standalone numbers (integers and decimals) from a string.
 */
export function extractNumbers(text: string): string[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ?? [];
}

/**
 * Validates AI commentary against the exact facts of a single ball.
 * Rejects output if it contains:
 *  - any number not present in the allowed ball facts
 *  - any known match player name not involved in this ball
 *  - multi-line or overly long text
 */
export function validateCommentaryOutput(
  candidate: string,
  ball: BallEvent,
  allMatchPlayers: string[]
): { valid: boolean; reason?: string } {
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 220) {
    return { valid: false, reason: 'Empty or too long' };
  }
  if (trimmed.includes('\n')) {
    return { valid: false, reason: 'Must be a single line' };
  }

  // Allowed numbers come strictly from this ball's facts
  const allowedNumbers = new Set<string>([
    String(ball.over),
    String(ball.ballInOver),
    String(ball.runsOffBat),
    String(ball.extras.runs),
    String(ball.runsOffBat + ball.extras.runs),
    String(ball.score.runs),
    String(ball.score.wickets),
    ball.score.overs,
    String(ball.score.runRate),
    ball.score.runRate.toFixed(2)
  ]);
  if (ball.score.target !== null) {
    allowedNumbers.add(String(ball.score.target));
  }
  // Also allow parts of "overs" string like "4.3" -> "4", "3"
  for (const part of ball.score.overs.split('.')) {
    allowedNumbers.add(part);
  }
  // Common cricket words that contain digits are rare, but check every literal number
  const numbersInOutput = extractNumbers(trimmed);
  for (const num of numbersInOutput) {
    if (!allowedNumbers.has(num)) {
      return { valid: false, reason: `Invented number "${num}" not present in ball data` };
    }
  }

  // Reject names of players from the match who are NOT involved in this ball
  const involvedNames = new Set(
    [ball.striker, ball.nonStriker, ball.bowler, ball.wicket.playerOut]
      .filter((n): n is string => Boolean(n))
      .map((n) => n.toLowerCase())
  );
  const involvedTokens = new Set<string>();
  for (const name of involvedNames) {
    for (const part of name.split(/\s+/)) {
      if (part.length >= 3) involvedTokens.add(part);
    }
  }

  const lower = trimmed.toLowerCase();
  for (const player of allMatchPlayers) {
    const pLower = player.toLowerCase();
    if (involvedNames.has(pLower)) continue;
    // Check full name
    if (lower.includes(pLower)) {
      return { valid: false, reason: `Mentioned uninvolved player "${player}"` };
    }
    // Check distinctive surname/first name (length >= 4) if not shared by involved players
    const parts = pLower.split(/\s+/);
    for (const part of parts) {
      if (part.length >= 4 && !involvedTokens.has(part)) {
        const re = new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(trimmed)) {
          return { valid: false, reason: `Mentioned uninvolved player token "${part}"` };
        }
      }
    }
  }

  return { valid: true };
}
