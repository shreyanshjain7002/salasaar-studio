/**
 * The opening shot: numbered stills rendered ahead of time and drawn to a canvas as you scroll.
 * Files arrive coarse to fine, so scrubbing works long before the last one lands, and only the
 * stills around the current one are kept decoded to stay light on memory.
 */
export interface FilmSource {
  dir: string;
  count: number;
}

export const FILM_WIDE: FilmSource = { dir: '/film/wide', count: 60 };
export const FILM_TALL: FilmSource = { dir: '/film/tall', count: 44 };

const KEEP_AROUND = 7;
const PARALLEL_DOWNLOADS = 6;

const still = (src: FilmSource, i: number) => `${src.dir}/${String(i).padStart(3, '0')}.webp`;

export class Film {
  private blobs = new Map<number, Blob>();
  private decoded = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private wanted = 0;
  private drawn = -1;
  private abort = new AbortController();
  private ctx: CanvasRenderingContext2D | null;

  constructor(
    private canvas: HTMLCanvasElement,
    private source: FilmSource,
    private onReady: () => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false });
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
          if (Math.abs(i - this.wanted) <= KEEP_AROUND) this.decodeNear();
        }
      } catch {
        /* a missing still is skipped; its neighbour is shown instead */
      }
      return next();
    };
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, next));
  }

  private decodeNear() {
    for (const [i, bitmap] of this.decoded) {
      if (Math.abs(i - this.wanted) > KEEP_AROUND + 2) {
        bitmap.close();
        this.decoded.delete(i);
      }
    }
    const near = [...this.blobs.keys()]
      .sort((a, b) => Math.abs(a - this.wanted) - Math.abs(b - this.wanted))
      .slice(0, KEEP_AROUND * 2);
    for (const i of near) {
      if (this.decoded.has(i) || this.decoding.has(i)) continue;
      this.decoding.add(i);
      createImageBitmap(this.blobs.get(i)!)
        .then((bitmap) => {
          if (this.abort.signal.aborted) return bitmap.close();
          this.decoded.set(i, bitmap);
          this.paint();
        })
        .catch(() => this.blobs.delete(i))
        .finally(() => this.decoding.delete(i));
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
    this.ctx.drawImage(bitmap, 0, 0);
    if (this.drawn < 0) this.onReady();
    this.drawn = best;
  }

  /** @param position 0 to 1 through the shot */
  seek(position: number) {
    const i = Math.round(position * (this.source.count - 1));
    if (i === this.wanted && this.drawn === i) return;
    this.wanted = i;
    this.paint();
    this.decodeNear();
  }

  dispose() {
    this.abort.abort();
    this.decoded.forEach((b) => b.close());
    this.decoded.clear();
    this.blobs.clear();
  }
}
