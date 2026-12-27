import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calcRunRate,
  computeInningsScorecard,
  createInitialInningsState,
  formatOvers,
  getScript,
  getTeamsForInnings
} from '../../server/src/engine/cricket.js';

describe('Cricket Engine Unit Tests (M2)', () => {
  it('formats overs strictly from legal balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(11)).toBe('1.5');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate = runs / (legalBalls / 6)', () => {
    expect(calcRunRate(0, 0)).toBe(0);
    expect(calcRunRate(10, 0)).toBe(0);
    expect(calcRunRate(12, 6)).toBe(12);
    expect(calcRunRate(9, 6)).toBe(9);
    expect(calcRunRate(15, 10)).toBe(9);
    expect(calcRunRate(25, 18)).toBe(8.33);
  });

  it('wides and no-balls add runs but do NOT count as legal balls', () => {
    let state = createInitialInningsState({
      matchId: 'demo',
      loop: 1,
      innings: 1,
      scriptIndex: 0,
      seq: 0,
      target: null
    });

    // Legal ball 1: single
    let step = applyDelivery(state, { runsOffBat: 1, extrasType: null, extrasRuns: 0, wicketKind: null });
    expect(step.ball.legal).toBe(true);
    expect(step.ball.score.overs).toBe('0.1');
    expect(step.ball.score.runs).toBe(1);
    expect(step.ball.over).toBe(1);
    expect(step.ball.ballInOver).toBe(1);
    state = step.nextState;

    // Wide: +1 run, still 0.1 overs
    step = applyDelivery(state, { runsOffBat: 0, extrasType: 'wide', extrasRuns: 1, wicketKind: null });
    expect(step.ball.legal).toBe(false);
    expect(step.ball.score.overs).toBe('0.1');
    expect(step.ball.score.runs).toBe(2);
    expect(step.ball.ballInOver).toBe(1);
    state = step.nextState;

    // No-ball with boundary 4: +5 runs, still 0.1 overs
    step = applyDelivery(state, { runsOffBat: 4, extrasType: 'noball', extrasRuns: 1, wicketKind: null });
    expect(step.ball.legal).toBe(false);
    expect(step.ball.score.overs).toBe('0.1');
    expect(step.ball.score.runs).toBe(7);
    expect(step.ball.ballInOver).toBe(1);
    state = step.nextState;

    // Legal ball 2: dot
    step = applyDelivery(state, { runsOffBat: 0, extrasType: null, extrasRuns: 0, wicketKind: null });
    expect(step.ball.legal).toBe(true);
    expect(step.ball.score.overs).toBe('0.2');
    expect(step.ball.ballInOver).toBe(2);
  });

  it('rotates strike on odd runs and end of over (cancelling on odd last ball)', () => {
    const script = getScript(0);
    const { batters } = getTeamsForInnings(script, 1);

    let state = createInitialInningsState({
      matchId: 'demo',
      loop: 1,
      innings: 1,
      scriptIndex: 0,
      seq: 0,
      target: null
    });

    // Ball 1: batter[0] hits 1 -> batter[1] on strike
    let step = applyDelivery(state, { runsOffBat: 1, extrasType: null, extrasRuns: 0, wicketKind: null });
    expect(step.ball.striker).toBe(batters[0]);
    state = step.nextState;
    expect(batters[state.strikerIdx]).toBe(batters[1]);

    // Balls 2-5: dots -> batter[1] stays on strike
    for (let i = 0; i < 4; i++) {
      step = applyDelivery(state, { runsOffBat: 0, extrasType: null, extrasRuns: 0, wicketKind: null });
      state = step.nextState;
    }
    expect(batters[state.strikerIdx]).toBe(batters[1]);

    // Ball 6: odd run (1) + end of over swap -> batter[1] stays on strike for over 2
    step = applyDelivery(state, { runsOffBat: 1, extrasType: null, extrasRuns: 0, wicketKind: null });
    state = step.nextState;
    expect(step.ball.score.overs).toBe('1.0');
    expect(batters[state.strikerIdx]).toBe(batters[1]);
    expect(state.bowlerIdx).toBe(1);
  });

  it('byes and leg-byes do not credit the batter in scorecard', () => {
    let state = createInitialInningsState({
      matchId: 'demo',
      loop: 1,
      innings: 1,
      scriptIndex: 0,
      seq: 0,
      target: null
    });
    const balls = [];

    const b1 = applyDelivery(state, { runsOffBat: 0, extrasType: 'bye', extrasRuns: 4, wicketKind: null });
    balls.push(b1.ball);
    state = b1.nextState;

    const b2 = applyDelivery(state, { runsOffBat: 0, extrasType: 'legbye', extrasRuns: 2, wicketKind: null });
    balls.push(b2.ball);
    state = b2.nextState;

    const card = computeInningsScorecard(balls)!;
    expect(card.score.runs).toBe(6);
    expect(card.extras.byes).toBe(4);
    expect(card.extras.legbyes).toBe(2);
    expect(card.batters[0].runs).toBe(0);
    expect(card.batters[0].balls).toBe(2);
    expect(card.bowlers[0].runs).toBe(0); // byes/legbyes don't count against bowler
  });

  it('ends innings on 10 wickets and replaces batters properly', () => {
    let state = createInitialInningsState({
      matchId: 'demo',
      loop: 1,
      innings: 1,
      scriptIndex: 0,
      seq: 0,
      target: null
    });

    let last;
    for (let i = 0; i < 10; i++) {
      last = applyDelivery(state, {
        runsOffBat: 0,
        extrasType: null,
        extrasRuns: 0,
        wicketKind: 'bowled'
      });
      state = last.nextState;
    }

    expect(last!.inningsEnded).toBe(true);
    expect(last!.matchEnded).toBe(false);
    expect(last!.ball.score.wickets).toBe(10);
    // State transitioned to innings 2 with target = 1, keeping seq monotonic!
    expect(state.innings).toBe(2);
    expect(state.target).toBe(1);
    expect(state.seq).toBe(10);
  });

  it('ends chase when target is reached and advances loop keeping seq monotonic', () => {
    let state = createInitialInningsState({
      matchId: 'demo',
      loop: 1,
      innings: 2,
      scriptIndex: 0,
      seq: 120,
      target: 10
    });

    const b1 = applyDelivery(state, { runsOffBat: 6, extrasType: null, extrasRuns: 0, wicketKind: null });
    expect(b1.inningsEnded).toBe(false);
    expect(b1.matchEnded).toBe(false);

    const b2 = applyDelivery(b1.nextState, { runsOffBat: 4, extrasType: null, extrasRuns: 0, wicketKind: null });
    expect(b2.inningsEnded).toBe(true);
    expect(b2.matchEnded).toBe(true);
    expect(b2.ball.score.runs).toBe(10);
    // Rotated to loop 2, innings 1, next script, seq NEVER reset
    expect(b2.nextState.loop).toBe(2);
    expect(b2.nextState.innings).toBe(1);
    expect(b2.nextState.scriptIndex).toBe(1);
    expect(b2.nextState.seq).toBe(122);
  });
});
