# SALASAR STUDIO — LOCAL-ONLY ARCHITECTURE

SALASAR Studio operates as a **100% standalone, local-first web application** with zero remote database, zero remote storage, zero remote authentication, and zero external backend dependencies.

---

## 1. Four-Layer Local Storage Architecture

| Layer | Technology / Location | Purpose | Persistence Scope |
|---|---|---|---|
| **1. Canonical Seed & Static Config** | `src/lib/fallbackData.ts`, `src/state/studioState.tsx`, `src/containers/*/config.ts` | Default studio identity, 5 service categories, 24 services, 5 process stages, 10 clients, 3 local growth reels, default social/contact seeds, and 3D container definitions | Permanent (bundled with application code) |
| **2. Permanent Project Media** | `public/media/` and `public/assets/` | Canonical local videos, logos, founder photo, service artwork, hub covers, and fonts served directly from root-relative paths (`/media/...`, `/assets/...`) | Permanent (shipped in `dist/` and visible to all visitors) |
| **3. Structured Editable State** | Browser **LocalStorage** key `salasar_studio_db_v1` (`src/lib/localStore.ts`) | Small JSON collections editable via the local Admin Dashboard (studio profile, services, clients, client profiles, client projects, timelines, process stages, reels metadata, metrics, achievements metadata, contact details, social links, site settings) | Browser/device-local until exported via JSON backup |
| **4. Browser-Uploaded Binary Media** | Browser **IndexedDB** database `salasar_studio_media_v1`, object store `media_blobs` (`src/lib/localMediaStore.ts`) | Binary `Blob` storage for newly uploaded files in the Admin Dashboard before they are exported to `public/media/` | Browser/device-local until exported to `public/media/` |

---

## 2. Core Data Modules

### `src/lib/localStore.ts`
- **Key:** `salasar_studio_db_v1` (Schema Version `1`).
- **Auto-Initialization & Recovery:** On first load (or if LocalStorage data is corrupted or missing collections), `validateAndHydrateDatabase()` seeds canonical defaults from `src/lib/fallbackData.ts` without discarding valid edits.
- **Cross-Tab Synchronization:** Writes emit both an in-tab custom event (`salasar:data-refresh`), a `BroadcastChannel('salasar_studio_db_sync')` notification, and respond to native `window` `'storage'` events so multiple open browser tabs stay synchronized without any remote Realtime server.
- **Backup & Restore:** Supports full JSON export (`exportLocalDatabaseJson`), validated JSON import (`importLocalDatabaseJson`), and reset to canonical defaults (`resetLocalDatabase`).

### `src/lib/localMediaStore.ts`
- **Database:** `salasar_studio_media_v1` (`version 1`), object store `media_blobs` (keyed by `id`, indexed by `category` and `createdAt`).
- **Reference Convention:** Metadata records in `LocalStorage` store `idb://<mediaId>` strings rather than Base64 blobs, avoiding LocalStorage's ~5–10 MB quota limit.
- **Managed Object URL Cache:** `resolveLocalMediaUrl()` resolves `idb://` references into cached `blob:` URLs for `<video>` and `<img>` tags, while permanent paths (`/media/...`, `/assets/...`) pass through unchanged. Object URLs are revoked on blob deletion, store clear, and `pagehide`.

### `src/lib/data.ts`
Preserves all existing TypeScript interfaces and all **11+ React hooks** with zero component rewrites across Containers 01–07:
- `useStudioProfile()`
- `useServices()` (and `useServiceCategories()`)
- `useProcessStages()`
- `useClients()` *(single shared client source for Container 03 and Container 05)*
- `useClientProfile(clientId)`
- `useStudioReels()`
- `useStudioMetrics()`
- `useAchievementVideos()`
- `useSocialLinks()`
- `useContactDetails()`
- `useSiteSettings()` (and `useSiteSetting(key)`)

---

## 3. Data Flow Diagram

```text
Canonical Defaults (src/lib/fallbackData.ts)
        │ (first boot / missing collections)
        ▼
LocalStorage: salasar_studio_db_v1  ◄────►  AdminDashboard (CRUD + JSON Export/Import)
        │                                          │
        │ (idb:// refs resolved via)               │ (file upload / export)
        ▼                                          ▼
src/lib/data.ts (11 React hooks)   ◄────  IndexedDB: salasar_studio_media_v1 / media_blobs
        │                                          │
        │                                          ▼ (manual export by owner)
        ▼                                  public/media/* (permanent project files)
Containers 01–07 + 3D Harbour Yard
```

---

## 4. Offline Archive Isolation

A one-time offline safety archive was created completely outside this repository (`SALASAR_OFFLINE_ARCHIVE_2026/`). The application **never** imports, reads, queries, or references that archive at build time or runtime.
