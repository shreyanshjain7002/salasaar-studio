import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export type ContainerId =
  | 'studio'
  | 'services'
  | 'about'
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
    color: '#E9E1D2',
    accentColor: '#B99A6A',
  },
  {
    id: 'services',
    index: '02',
    label: 'Our Work & Services',
    shortLabel: 'WORK & SERVICES',
    color: '#D8E8DF',
    accentColor: '#B99A6A',
  },
  {
    id: 'about',
    index: '03',
    label: 'About Us',
    shortLabel: 'ABOUT US',
    color: '#F0DCD4',
    accentColor: '#B99A6A',
  },
  {
    id: 'workflow',
    index: '04',
    label: 'Our Process',
    shortLabel: 'OUR PROCESS',
    color: '#DCE6F3',
    accentColor: '#B99A6A',
  },
  {
    id: 'journey',
    index: '05',
    label: 'Our Clients',
    shortLabel: 'OUR CLIENTS',
    color: '#E8DFF0',
    accentColor: '#B99A6A',
  },
  {
    id: 'inside',
    index: '06',
    label: 'Studio Hub',
    shortLabel: 'STUDIO HUB',
    color: '#F2E7C8',
    accentColor: '#B99A6A',
  },
  {
    id: 'connect',
    index: '07',
    label: 'Connect With Us',
    shortLabel: 'CONNECT',
    color: '#E7D9DD',
    accentColor: '#B99A6A',
  },
];

export interface OverlayState {
  serviceCategoryId: string | null;
  clientId: string | null;
  clientSource: 'work' | 'journey' | null;
  processStageId: string | null;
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
  openServiceCategory: (id: string | null) => void;
  openClient: (id: string | null, source: 'work' | 'journey') => void;
  openProcessStage: (id: string | null) => void;
  closeOverlay: () => void;
  reducedMotion: boolean;
}

const StudioContext = createContext<StudioState | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const [active, setActiveState] = useState<ContainerId | null>(null);
  const [revealed, setRevealed] = useState<ContainerId | null>(null);
  const [isTransitioning, setTransitioning] = useState(false);
  const userInteracted = useRef(false);

  const [overlay, setOverlay] = useState<OverlayState>({
    serviceCategoryId: null,
    clientId: null,
    clientSource: null,
    processStageId: null,
  });

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const closeOverlay = useCallback(() => {
    setOverlay({ serviceCategoryId: null, clientId: null, clientSource: null, processStageId: null });
  }, []);

  const setActive = useCallback(
    (next: ContainerId | null) => {
      userInteracted.current = true;
      closeOverlay();
      if (next === null) {
        setRevealed(null);
        setActiveState(null);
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

  // Section 03.G: On initial load, show all 7 containers + PORTFOLIO + crane, then open Container 1
  useEffect(() => {
    const delay = reducedMotion ? 200 : 1100;
    const timer = window.setTimeout(() => {
      if (!userInteracted.current) {
        setActiveState('studio');
        if (reducedMotion) {
          setRevealed('studio');
        } else {
          setTransitioning(true);
        }
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [reducedMotion]);

  const openServiceCategory = useCallback((id: string | null) => {
    setOverlay((o) => ({ ...o, serviceCategoryId: id }));
  }, []);

  const openClient = useCallback((id: string | null, source: 'work' | 'journey') => {
    setOverlay((o) => ({ ...o, clientId: id, clientSource: id ? source : null }));
  }, []);

  const openProcessStage = useCallback((id: string | null) => {
    setOverlay((o) => ({ ...o, processStageId: id }));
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
      openServiceCategory,
      openClient,
      openProcessStage,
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
      openServiceCategory,
      openClient,
      openProcessStage,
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
