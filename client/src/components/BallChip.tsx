import type { BallEvent } from '../../../shared/src/types';
import { ballChipLabel } from '../lib/scorecard';

interface BallChipProps {
  ball: BallEvent;
  size?: 'sm' | 'md';
}

export function BallChip({ ball, size = 'md' }: BallChipProps) {
  const label = ballChipLabel(ball);
  let palette = 'bg-card-high text-ink border border-line-strong';

  if (ball.wicket.kind) {
    palette = 'bg-live text-black font-extrabold border border-live';
  } else if (ball.runsOffBat === 4 || ball.runsOffBat === 6) {
    palette = 'bg-boundary text-canvas font-extrabold border border-boundary';
  } else if (ball.extras.type === 'wide' || ball.extras.type === 'noball') {
    palette = 'bg-brand-dark text-brand-ink font-bold border border-brand';
  }

  const dims =
    size === 'sm'
      ? 'h-8 min-w-[2rem] px-1.5 text-xs'
      : 'h-9 min-w-[2.25rem] px-2 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-display tnum shrink-0 ${dims} ${palette}`}
      aria-label={label === 'W' ? 'Wicket' : `${label}`}
    >
      {label}
    </span>
  );
}
