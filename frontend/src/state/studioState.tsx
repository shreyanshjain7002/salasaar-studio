import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type ContainerId =
  | 'studio'
  | 'services'
  | 'work'
  | 'workflow'
  | 'journey'
  | 'inside'
  | 'connect';

export interface ContainerMeta {
  id: ContainerId;
  index: string;
  label: string;
  shortLabel: string;
  color: string;
  accentColor: string;
}

export const CONTAINERS: ContainerMeta[] = [
  {
    id: 'studio',
    index: '01',
    label: 'The Studio',
    shortLabel: 'THE STUDIO',
    color: '#A3121D',
    accentColor: '#E5A823',
  },
  {
    id: 'services',
    index: '02',
    label: 'Our Services',
    shortLabel: 'OUR SERVICES',
    color: '#0F5F4C',
    accentColor: '#E5A823',
  },
  {
    id: 'work',
    index: '03',
    label: 'Our Work',
    shortLabel: 'OUR WORK',
    color: '#1D3F86',
    accentColor: '#E5A823',
  },
  {
    id: 'workflow',
    index: '04',
    label: 'Our Process',
    shortLabel: 'OUR PROCESS',
    color: '#BF4A17',
    accentColor: '#E5A823',
  },
  {
    id: 'journey',
    index: '05',
    label: 'Our Clients',
    shortLabel: 'OUR CLIENTS',
    color: '#C98714',
    accentColor: '#E5A823',
  },
  {
    id: 'inside',
    index: '06',
    label: 'Studio Hub',
    shortLabel: 'STUDIO HUB',
    color: '#861545',
    accentColor: '#E5A823',
  },
  {
    id: 'connect',
    index: '07',
    label: 'Connect With Us',
    shortLabel: 'CONNECT WITH US',
    color: '#4A2A7A',
    accentColor: '#E5A823',
  },
];

export interface OverlayState {
  clientId: string | null;
  clientSource: 'work' | 'journey' | null;
}

interface StudioState {
  /** Container currently targeted by the crane (null = main 7-container depot overview). */
  active: ContainerId | null;
  /** Container whose doors are open and content is revealed. */
  revealed: ContainerId | null;
  /** True while crane is traveling / gripping / lifting / returning. */
  isTransitioning: boolean;
  setActive: (c: ContainerId | null) => void;
  markRevealed: (c: ContainerId | null) => void;
  setTransitioning: (v: boolean) => void;
  overlay: OverlayState;
  openClient: (id: string | null, source: 'work' | 'journey') => void;
  closeOverlay: () => void;
  reducedMotion: boolean;
}

const StudioContext = createContext<StudioState | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const [active, setActiveState] = useState<ContainerId | null>(null);
  const [revealed, setRevealed] = useState<ContainerId | null>(null);
  const [isTransitioning, setTransitioning] = useState(false);

  const [overlay, setOverlay] = useState<OverlayState>({
    clientId: null,
    clientSource: null,
  });

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const closeOverlay = useCallback(() => {
    setOverlay({ clientId: null, clientSource: null });
  }, []);

  const setActive = useCallback(
    (next: ContainerId | null) => {
      closeOverlay();
      if (next === null) {
        const hadActive = active !== null;
        setRevealed(null);
        setActiveState(null);
        setTransitioning(hadActive && !reducedMotion);
        return;
      }
      if (next === active && revealed === next) return;
      setRevealed(null);
      setActiveState(next);
      if (reducedMotion) {
        setRevealed(next);
        setTransitioning(false);
      } else {
        setTransitioning(true);
      }
    },
    [active, revealed, closeOverlay, reducedMotion],
  );

  const markRevealed = useCallback((c: ContainerId | null) => {
    setRevealed(c);
    setTransitioning(false);
  }, []);

  const openClient = useCallback((id: string | null, source: 'work' | 'journey') => {
    setOverlay((o) => ({ ...o, clientId: id, clientSource: id ? source : null }));
  }, []);

  const value = useMemo(
    () => ({
      active,
      revealed,
      isTransitioning,
      setActive,
      markRevealed,
      setTransitioning,
      overlay,
      openClient,
      closeOverlay,
      reducedMotion,
    }),
    [
      active,
      revealed,
      isTransitioning,
      setActive,
      markRevealed,
      overlay,
      openClient,
      closeOverlay,
      reducedMotion,
    ],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioState {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
