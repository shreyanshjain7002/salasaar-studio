/**
 * Pre-rendered 3D: numbered stills drawn to a canvas as you scroll.
 * Files arrive coarse to fine, so scrubbing works long before the last one lands, and only the
 * stills around the current one are kept decoded to stay light on memory.
 */
export interface FilmSource {
  dir: string;
  count: number;
  /** Cut-out pictures that sit on the page colour. */
  alpha?: boolean;
}

export const FILM_WIDE: FilmSource = { dir: '/film/wide', count: 145 };
export const FILM_TALL: FilmSource = { dir: '/film/tall', count: 89 };
export const SHIP_WIDE: FilmSource = { dir: '/film/ship-wide', count: 56 };
export const SHIP_TALL: FilmSource = { dir: '/film/ship-tall', count: 36 };
export const CRANE: FilmSource = { dir: '/film/crane', count: 48, alpha: true };
export const SERVICE_OPEN: FilmSource[] = [
  { dir: '/film/service-1', count: 14, alpha: true },
  { dir: '/film/service-2', count: 14, alpha: true },
  { dir: '/film/service-3', count: 14, alpha: true },
  { dir: '/film/service-4', count: 14, alpha: true },
  { dir: '/film/service-5', count: 14, alpha: true },
];

const KEEP_AROUND = 10;
const PARALLEL_DECODES = 4;
const PARALLEL_DOWNLOADS = 6;

export const still = (src: FilmSource, i: number) => `${src.dir}/${String(i).padStart(3, '0')}.webp`;

export class Film {
  private blobs = new Map<number, Blob>();
  private decoded = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private wanted = 0;
  private drawn = -1;
  private resting = false;
  private abort = new AbortController();
  private ctx: CanvasRenderingContext2D | null;

  constructor(
    private canvas: HTMLCanvasElement,
    private source: FilmSource,
    private onReady: () => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: Boolean(source.alpha) });
    void this.download();
  }

  private async download() {
    const order: number[] = [];
    for (const step of [8, 4, 2, 1]) {
      for (let i = 0; i < this.source.count; i += step) if (!order.includes(i)) order.push(i);
    }
    const next = async (): Promise<void> => {
      const i = order.shift();
      if (i === undefined || this.abort.signal.aborted) return;
      try {
        const res = await fetch(still(this.source, i), { signal: this.abort.signal });
        if (res.ok) {
          this.blobs.set(i, await res.blob());
          this.decodeNear();
        }
      } catch {
        /* a missing still is skipped; its neighbour is shown instead */
      }
      return next();
    };
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, next));
  }

  private decodeNear() {
    if (this.resting) return;
    for (const [i, bitmap] of this.decoded) {
      if (Math.abs(i - this.wanted) > KEEP_AROUND + 2) {
        bitmap.close();
        this.decoded.delete(i);
      }
    }
    // Nearest first and only a few at once, so the still you are looking at never queues behind others
    for (let step = 0; step <= KEEP_AROUND * 2 && this.decoding.size < PARALLEL_DECODES; step += 1) {
      const i = this.wanted + (step % 2 ? 1 : -1) * Math.ceil(step / 2);
      const blob = this.blobs.get(i);
      if (!blob || this.decoded.has(i) || this.decoding.has(i)) continue;
      this.decoding.add(i);
      createImageBitmap(blob)
        .then((bitmap) => {
          if (this.abort.signal.aborted || this.resting) return bitmap.close();
          this.decoded.set(i, bitmap);
          this.paint();
        })
        .catch(() => this.blobs.delete(i))
        .finally(() => {
          this.decoding.delete(i);
          if (!this.abort.signal.aborted) this.decodeNear();
        });
    }
  }

  private paint() {
    let best = -1;
    for (const i of this.decoded.keys()) {
      if (best < 0 || Math.abs(i - this.wanted) < Math.abs(best - this.wanted)) best = i;
    }
    if (best < 0 || best === this.drawn || !this.ctx) return;
    const bitmap = this.decoded.get(best)!;
    if (this.canvas.width !== bitmap.width) {
      this.canvas.width = bitmap.width;
      this.canvas.height = bitmap.height;
    }
    if (this.source.alpha) this.ctx.clearRect(0, 0, bitmap.width, bitmap.height);
    this.ctx.drawImage(bitmap, 0, 0);
    if (this.drawn < 0) this.onReady();
    this.drawn = best;
  }

  /** @param position 0 to 1 through the shot */
  seek(position: number) {
    const i = Math.round(position * (this.source.count - 1));
    if (i === this.wanted && (this.drawn === i || this.decoded.has(i))) return;
    this.wanted = i;
    this.paint();
    this.decodeNear();
  }

  /** Off screen: drop the decoded stills and keep only the small files. */
  rest(resting: boolean) {
    if (resting === this.resting) return;
    this.resting = resting;
    if (resting) {
      this.decoded.forEach((b) => b.close());
      this.decoded.clear();
    } else this.decodeNear();
  }

  dispose() {
    this.abort.abort();
    this.decoded.forEach((b) => b.close());
    this.decoded.clear();
    this.blobs.clear();
  }
}
