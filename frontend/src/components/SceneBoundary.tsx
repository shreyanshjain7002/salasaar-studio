import { Component, useEffect, type ReactNode } from 'react';
import { useStudio } from '@/state/studioState';

/** Keeps one failed 3D scene (no WebGL, a missing asset) from blanking the whole site. */
export class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Without the yard there is no crane to open containers, so open them straight away. */
export function StaticYard() {
  const { active, revealed, isTransitioning, markRevealed } = useStudio();
  useEffect(() => {
    if (active !== revealed || isTransitioning) markRevealed(active);
  }, [active, revealed, isTransitioning, markRevealed]);
  return <div className="yard-sky fixed inset-0" />;
}

export function SectionFailed() {
  const { active, setActive } = useStudio();
  if (!active) return null;
  return (
    <div
      role="alertdialog"
      aria-label="Section unavailable"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-5 bg-[#180609] px-6 text-center text-[#F5EBDD]"
    >
      <p className="font-display text-3xl">This section couldn&apos;t load on your device.</p>
      <p className="max-w-md text-sm text-[#F5EBDD]/80">
        You can still reach the studio on{' '}
        <a className="text-[#F3CD75] underline" href="tel:+919636166041">
          +91 9636166041
        </a>
        .
      </p>
      <button type="button" autoFocus onClick={() => setActive(null)} className="btn-brand focus-ring">
        Back to the yard
      </button>
    </div>
  );
}
