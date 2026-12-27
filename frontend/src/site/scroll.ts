import { useEffect, useRef, type RefObject } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Follows how far a tall section has been scrolled (0 to 1) with a little easing.
 * Runs only while something is still moving, so an idle page costs nothing.
 */
export function useEasedProgress(
  ref: RefObject<HTMLElement>,
  onFrame: (progress: number, velocity: number) => void,
  { ease = 0.16, enabled = true } = {},
) {
  const callback = useRef(onFrame);
  callback.current = onFrame;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let raf = 0;
    let current = -1;
    let last = 0;
    let top = 0;
    let span = 1;

    const measure = () => {
      top = el.getBoundingClientRect().top + window.scrollY;
      span = Math.max(1, el.offsetHeight - window.innerHeight);
    };
    const target = () => Math.min(1, Math.max(0, (window.scrollY - top) / span));

    const tick = (now: number) => {
      const dt = Math.min(64, now - last || 16);
      last = now;
      const goal = target();
      if (current < 0) current = goal;
      // Same feel on 60Hz and 120Hz screens
      const next = current + (goal - current) * (1 - Math.pow(1 - ease, dt / 16.7));
      const velocity = (next - current) / dt;
      current = Math.abs(goal - next) < 0.0004 ? goal : next;
      callback.current(current, velocity);
      raf = current === goal && Math.abs(velocity) < 1e-6 ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const remeasure = () => {
      measure();
      wake();
    };

    remeasure();
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', remeasure);
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', remeasure);
      observer.disconnect();
    };
  }, [ref, enabled, ease]);
}

let cancelGlide: (() => void) | null = null;

/** Scrolls to a section at a set pace. Any wheel, touch or key press hands control straight back. */
export function glideTo(id: string, ms = 900) {
  const el = document.getElementById(id);
  if (!el) return;
  cancelGlide?.();
  const to = el.getBoundingClientRect().top + window.scrollY;
  if (prefersReducedMotion()) {
    window.scrollTo(0, to);
    return;
  }
  const from = window.scrollY;
  const start = performance.now();
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    ['wheel', 'touchstart', 'keydown'].forEach((e) => window.removeEventListener(e, stop));
    cancelGlide = null;
  };
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    window.scrollTo(0, from + (to - from) * eased);
    if (t < 1) raf = requestAnimationFrame(step);
    else stop();
  };
  ['wheel', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, stop, { passive: true }));
  cancelGlide = stop;
  raf = requestAnimationFrame(step);
}
