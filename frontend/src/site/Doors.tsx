import type { CSSProperties } from 'react';
import { SECTIONS, type SectionId } from './sections';

/**
 * A pair of steel container doors across the whole screen. The section behind them sets `--open`
 * (0 shut, 1 wide) on its stage as you scroll.
 */
export function Doors({ id }: { id: SectionId }) {
  const { number, label, color } = SECTIONS.find((s) => s.id === id)!;
  const leaf = (side: 'left' | 'right') => (
    <div className={`doors__leaf doors__leaf--${side}`}>
      <img src={`/film/doors-${number}.webp`} alt="" loading="lazy" decoding="async" />
    </div>
  );
  return (
    <div className="doors" style={{ '--steel': color } as CSSProperties}>
      {leaf('left')}
      {leaf('right')}
      <h2 className="doors__name">
        <span className="doors__number">{number}</span>
        <span className="doors__label">{label}</span>
      </h2>
    </div>
  );
}

/** Opens the doors over the first part of a section's scroll. */
export const doorsAt = (progress: number, by: number) => {
  const t = Math.min(1, Math.max(0, progress / by));
  return String(t * t * (3 - 2 * t));
};
