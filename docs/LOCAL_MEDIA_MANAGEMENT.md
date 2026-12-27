# SALASAR STUDIO — LOCAL MEDIA MANAGEMENT GUIDE

All permanent portfolio media lives directly inside the project repository under `public/media/` and `public/assets/`. No remote storage service or CDN dependency is required.

---

## 1. Permanent Media Directory Structure

```text
public/
  media/
    growth-reels/       # Behind-the-scenes videos for Container 06 -> Growth
      reel-01.mp4       # Behind The Scenes – Episode 01 (2.78 MB, video/mp4)
      reel-02.mov       # Behind The Scenes – Creative Production (20.01 MB, video/quicktime)
      reel-03.mov       # Behind The Scenes – The Final Vision (5.10 MB, video/quicktime)
    achievements/       # Top client achievement videos (Container 06 -> Achievements)
    client-projects/    # Client campaign videos (Containers 03 & 05)
    client-logos/       # Additional / updated client logos
    thumbnails/         # Custom video poster thumbnails
    founder/            # Founder portraits
    studio/             # Studio brand assets
  assets/               # Existing static brand, founder, service, hub, and client-logo imagery
```

---

## 2. Project Files vs. Browser-Local IndexedDB Uploads

Understanding the difference between permanent project files and browser storage is essential:

1. **Permanent Project Files (`public/media/...`):**
   - Stored on disk inside the source repository and bundled into `dist/`.
   - Referenced by root-relative URLs such as `/media/growth-reels/reel-01.mp4`.
   - Visible to **every visitor on every browser and device** after building/deploying.

2. **Browser-Local Uploads (`IndexedDB: salasar_studio_media_v1 / media_blobs`):**
   - Created when you click **Upload Local** inside the browser Admin Dashboard.
   - Referenced in LocalStorage as `idb://<mediaId>`.
   - Persist across page reloads **only on the same browser and device** where they were uploaded (browsers do not allow web pages to write directly into `public/media/`).

### Promoting a Browser Upload to a Permanent Project File
1. Open **Studio Admin → Local Media & Backup** (or click **Export File** directly next to an `idb://` input field).
2. Click **Download File** to save the uploaded file to disk.
3. Move the downloaded file into the suggested project folder (for example, `public/media/growth-reels/reel-04.mp4`).
4. Replace the `idb://...` path in the Admin Dashboard (and in `src/lib/fallbackData.ts` if it should be part of the default seed for all new visitors) with `/media/growth-reels/reel-04.mp4`.
5. Delete the temporary IndexedDB copy from **Local Media & Backup** to free browser storage.

---

## 3. Video Format & `.MOV` Compatibility Notes

During migration, all three original behind-the-scenes reels were preserved verbatim inside `public/media/growth-reels/`:

| File | Size | Format | Browser Playback Note |
|---|---:|---|---|
| `public/media/growth-reels/reel-01.mp4` | `2.78 MB` | `video/mp4` | Standard MP4 — recommended format for all browsers. |
| `public/media/growth-reels/reel-02.mov` | `20.01 MB` | `video/quicktime` (`.MOV`) | Original `.MOV` preserved. `ffmpeg` was not installed in this environment, so conversion was **not** run automatically. Some non-Safari browsers (Chrome/Firefox/Android) may fail to decode HEVC/QuickTime `.MOV` streams or omit audio, and 20 MB is heavy for mobile bandwidth. |
| `public/media/growth-reels/reel-03.mov` | `5.10 MB` | `video/quicktime` (`.MOV`) | Original `.MOV` preserved. Same `.MOV` cross-browser compatibility recommendation applies. |

### Recommended Manual Conversion Command (Once `ffmpeg` Is Installed)
Keep the original `.mov` files archived offline, and create browser-universal H.264/AAC `.mp4` versions:

```bash
ffmpeg -i public/media/growth-reels/reel-02.mov -c:v libx264 -crf 24 -preset medium -movflags +faststart -c:a aac -b:a 128k public/media/growth-reels/reel-02.mp4
ffmpeg -i public/media/growth-reels/reel-03.mov -c:v libx264 -crf 24 -preset medium -movflags +faststart -c:a aac -b:a 128k public/media/growth-reels/reel-03.mp4
```

Then update the paths in `src/lib/fallbackData.ts` (and Studio Admin → Growth Reels) from `.mov` to `.mp4`.
