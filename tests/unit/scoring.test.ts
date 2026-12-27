import { describe, expect, it } from 'vitest';
import { getNextPredictableOver, runsToBucket, scorePrediction } from '../../server/src/engine/scoring.js';

describe('Prediction Bucket & Scoring Unit Tests (M4)', () => {
  it('maps bucket boundaries correctly (5, 6, 10, 11)', () => {
    expect(runsToBucket(0)).toBe('0-5');
    expect(runsToBucket(5)).toBe('0-5');
    expect(runsToBucket(6)).toBe('6-10');
    expect(runsToBucket(10)).toBe('6-10');
    expect(runsToBucket(11)).toBe('11+');
    expect(runsToBucket(24)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, and 0 for opposite bucket', () => {
    expect(scorePrediction('0-5', 5)).toEqual({ points: 10, winningBucket: '0-5' });
    expect(scorePrediction('0-5', 6)).toEqual({ points: 3, winningBucket: '6-10' });
    expect(scorePrediction('0-5', 11)).toEqual({ points: 0, winningBucket: '11+' });

    expect(scorePrediction('6-10', 5)).toEqual({ points: 3, winningBucket: '0-5' });
    expect(scorePrediction('6-10', 6)).toEqual({ points: 10, winningBucket: '6-10' });
    expect(scorePrediction('6-10', 10)).toEqual({ points: 10, winningBucket: '6-10' });
    expect(scorePrediction('6-10', 11)).toEqual({ points: 3, winningBucket: '11+' });

    expect(scorePrediction('11+', 11)).toEqual({ points: 10, winningBucket: '11+' });
    expect(scorePrediction('11+', 10)).toEqual({ points: 3, winningBucket: '6-10' });
    expect(scorePrediction('11+', 4)).toEqual({ points: 0, winningBucket: '0-5' });
  });

  it('computes next predictable over including innings break', () => {
    expect(getNextPredictableOver(null, 1)).toEqual({ innings: 1, over: 1 });
    expect(
      getNextPredictableOver(
        { innings: 1, over: 1, legal: false, ballInOver: 0, inningsEnded: false, matchEnded: false },
        1
      )
    ).toEqual({ innings: 1, over: 2 });
    expect(
      getNextPredictableOver(
        { innings: 1, over: 20, legal: true, ballInOver: 6, inningsEnded: true, matchEnded: false },
        2
      )
    ).toEqual({ innings: 2, over: 1 });
    expect(
      getNextPredictableOver(
        { innings: 2, over: 20, legal: true, ballInOver: 3, inningsEnded: false, matchEnded: false },
        2
      )
    ).toBeNull();
  });
});
