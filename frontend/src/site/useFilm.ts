import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Film, type FilmSource } from './film';
import { prefersReducedMotion } from './scroll';

const TALL = '(max-aspect-ratio: 4/5)';

export function useTall() {
  const [tall, setTall] = useState(() => typeof window !== 'undefined' && window.matchMedia(TALL).matches);
  useEffect(() => {
    const portrait = window.matchMedia(TALL);
    const update = () => setTall(portrait.matches);
    portrait.addEventListener('change', update);
    return () => portrait.removeEventListener('change', update);
  }, []);
  return tall;
}

/** Loads a film when its canvas comes near the screen and lets it rest once it has gone by. */
export function useFilm(canvas: RefObject<HTMLCanvasElement>, wide: FilmSource, tall: FilmSource = wide, enabled = true) {
  const film = useRef<Film | null>(null);
  const position = useRef(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !enabled || prefersReducedMotion()) return;
    const portrait = window.matchMedia(TALL);
    let near = false;
    const load = () => {
      film.current?.dispose();
      film.current = new Film(el, portrait.matches ? tall : wide, () => setReady(true));
      film.current.seek(position.current);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near && !film.current) load();
        film.current?.rest(!near);
      },
      { rootMargin: '130% 0px' },
    );
    observer.observe(el);
    const swap = () => {
      if (film.current && wide !== tall) load();
    };
    portrait.addEventListener('change', swap);
    return () => {
      observer.disconnect();
      portrait.removeEventListener('change', swap);
      film.current?.dispose();
      film.current = null;
    };
  }, [canvas, wide, tall, enabled]);

  const seek = useCallback((to: number) => {
    position.current = to;
    film.current?.seek(to);
  }, []);
  return { seek, ready };
}
