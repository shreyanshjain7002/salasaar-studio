import { useEffect, useState } from 'react';

export const ADMIN_SESSION_HINT_KEY = 'salasar_admin_session_hint';

/**
 * Non-sensitive client-side hint indicating this browser previously authenticated
 * as Studio Admin. Never grants access on its own — App always verifies the real
 * server-side HTTP-only session cookie via `GET /api/auth/me` before showing any
 * admin UI. Keeps public visitors free of background 401 auth probes.
 */
export function hasAdminSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ADMIN_SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminSessionHint(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(ADMIN_SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(ADMIN_SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function isAdminEntryLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash.trim().toLowerCase();
  const path = window.location.pathname.trim().toLowerCase().replace(/\/+$/, '');
  return hash === '#admin' || path === '/admin';
}

export function clearAdminEntryLocation(): void {
  if (typeof window === 'undefined') return;
  if (!isAdminEntryLocation()) return;
  try {
    window.history.replaceState(null, '', '/');
  } catch {
    window.location.hash = '';
  }
}

export function getIsMobileViewport(breakpoint = 768): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < breakpoint;
}

/**
 * Lightweight matchMedia-backed mobile viewport detector (zero resize spam).
 */
export function useIsMobileViewport(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => getIsMobileViewport(breakpoint));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, [breakpoint]);

  return isMobile;
}
