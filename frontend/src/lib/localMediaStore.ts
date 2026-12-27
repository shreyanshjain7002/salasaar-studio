/**
 * SALASAR STUDIO — Browser-Local Media Store (IndexedDB)
 *
 * Database:    salasar_studio_media_v1
 * ObjectStore: media_blobs
 *
 * Stores binary Blobs uploaded through the local Admin Dashboard when a file
 * has not yet been copied into `public/media/`.
 *
 * References stored in LocalStorage (`salasar_studio_db_v1`) use the format:
 *   idb://<mediaId>
 *
 * Permanent project media lives in `public/media/...` and `public/assets/...`
 * and is referenced directly via root-relative URLs (e.g. `/media/growth-reels/reel-01.mp4`).
 */

export const MEDIA_DB_NAME = 'salasar_studio_media_v1';
export const MEDIA_DB_VERSION = 1;
export const MEDIA_STORE_NAME = 'media_blobs';
export const IDB_MEDIA_PREFIX = 'idb://';

export type LocalMediaCategory =
  | 'growth-reels'
  | 'achievements'
  | 'client-projects'
  | 'client-logos'
  | 'thumbnails'
  | 'founder'
  | 'studio';

export interface LocalMediaRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  category: LocalMediaCategory;
  blob: Blob;
  createdAt: string;
}

export type LocalMediaMeta = Omit<LocalMediaRecord, 'blob'>;

const objectUrlCache = new Map<string, string>();
let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function isIndexedDbMediaRef(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.startsWith(IDB_MEDIA_PREFIX);
}

export function extractMediaId(refOrId: string): string {
  return refOrId.startsWith(IDB_MEDIA_PREFIX) ? refOrId.slice(IDB_MEDIA_PREFIX.length) : refOrId;
}

export function makeMediaRef(id: string): string {
  return `${IDB_MEDIA_PREFIX}${extractMediaId(id)}`;
}

function generateMediaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `media_${crypto.randomUUID()}`;
  }
  return `media_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function openMediaDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = window.indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        const store = db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB media store.'));
    };
  });

  return dbPromise;
}

/**
 * Save a user-selected File into IndexedDB (`salasar_studio_media_v1` / `media_blobs`).
 * Returns a persistent `idb://<id>` reference safe to store inside LocalStorage metadata.
 */
export async function saveLocalMedia(
  file: File,
  category: LocalMediaCategory = 'studio',
): Promise<{ ref: string; meta: LocalMediaMeta }> {
  const db = await openMediaDb();
  const id = generateMediaId();
  const record: LocalMediaRecord = {
    id,
    name: file.name || `${id}.bin`,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    category,
    blob: file,
    createdAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write media blob to IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write transaction aborted.'));
  });

  const { blob: _blob, ...meta } = record;
  void _blob;
  return { ref: makeMediaRef(id), meta };
}

export async function getLocalMediaRecord(refOrId: string): Promise<LocalMediaRecord | null> {
  if (!isIndexedDbAvailable()) return null;
  const id = extractMediaId(refOrId);
  const db = await openMediaDb();

  return new Promise<LocalMediaRecord | null>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as LocalMediaRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read media blob from IndexedDB.'));
  });
}

export async function listLocalMedia(): Promise<LocalMediaMeta[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openMediaDb();

  return new Promise<LocalMediaMeta[]>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const req = tx.objectStore(MEDIA_STORE_NAME).getAll();
    req.onsuccess = () => {
      const records = (req.result as LocalMediaRecord[] | undefined) ?? [];
      const metas = records
        .map(({ blob: _blob, ...meta }) => {
          void _blob;
          return meta;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(metas);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list local media blobs.'));
  });
}

export function revokeLocalMediaUrl(refOrId: string): void {
  const id = extractMediaId(refOrId);
  const existing = objectUrlCache.get(id);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(id);
  }
}

export function revokeAllLocalMediaUrls(): void {
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}

export async function deleteLocalMedia(refOrId: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const id = extractMediaId(refOrId);
  revokeLocalMediaUrl(id);
  const db = await openMediaDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete media blob from IndexedDB.'));
  });
}

export async function clearAllLocalMedia(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  revokeAllLocalMediaUrls();
  const db = await openMediaDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB media store.'));
  });
}

/**
 * Resolves a stored media reference into a browser-playable URL.
 * - Permanent project paths (`/media/...`, `/assets/...`) and external URLs pass through unchanged.
 * - `idb://<id>` references are loaded from IndexedDB and cached as Object URLs.
 */
export async function resolveLocalMediaUrl(ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null;
  const trimmed = ref.trim();
  if (!trimmed) return null;
  if (!isIndexedDbMediaRef(trimmed)) return trimmed;

  const id = extractMediaId(trimmed);
  const cached = objectUrlCache.get(id);
  if (cached) return cached;

  try {
    const record = await getLocalMediaRecord(id);
    if (!record?.blob) return null;
    const url = URL.createObjectURL(record.blob);
    objectUrlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * Exports a browser-local IndexedDB media blob as a downloaded file so the owner
 * can place it permanently inside `public/media/<category>/` and update its path.
 */
export async function exportLocalMediaFile(refOrId: string): Promise<{ ok: boolean; suggestedPath?: string }> {
  const record = await getLocalMediaRecord(refOrId);
  if (!record?.blob) return { ok: false };

  const safeName = record.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const url = URL.createObjectURL(record.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return {
    ok: true,
    suggestedPath: `/media/${record.category}/${safeName}`,
  };
}

export async function getLocalStorageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    return {
      usage: est.usage ?? 0,
      quota: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    revokeAllLocalMediaUrls();
  });
}
