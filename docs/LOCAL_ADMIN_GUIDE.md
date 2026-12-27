# SALASAR STUDIO — LOCAL ADMIN GUIDE

The **SALASAR STUDIO Manager** (`src/pages/AdminDashboard.tsx`) manages all portfolio collections locally using browser **LocalStorage** (`salasar_studio_db_v1`) and **IndexedDB** (`salasar_studio_media_v1` / `media_blobs`).

---

## 1. Opening Local Admin

Click the **Studio Admin** button in the bottom-right corner of the main portfolio deck to open the manager. Click **Back to portfolio** at any time to return; all changes take effect immediately across the portfolio and across open tabs.

---

## 2. Managed Sections (Full Local Add / Edit / Delete)

| Admin Tab | What You Can Manage |
|---|---|
| **Studio & Contact** | Studio name, tagline, intro, philosophy, founder details, founder photo, studio logo, contact name, phone, email, and WhatsApp URL. |
| **Services** | Add, edit, re-categorize, or delete services across the 5 approved service categories. |
| **Clients** | Add, edit, or delete clients (shared seamlessly by Container 03 and Container 05), upload/set logos, and edit client journey JSON (onboarding date, featured video, social stats, and timelines). |
| **Client Projects** | Add, edit, or delete published project entries linked to any client, with video and thumbnail paths/uploads. |
| **Process Stages** | Add, edit, reorder, or delete workflow stages (`Discovery`, `Strategy`, `Creation`, `Execution`, `Growth`). |
| **Growth Reels** | Add, edit, toggle active status, reorder, or delete behind-the-scenes reels for Container 06 → Growth. |
| **Metrics** | Add, edit, or delete verified performance metrics (label, value, unit, period, description) for Container 06 → Dashboard. |
| **Achievements** | Add, edit, publish/unpublish, or delete client achievement videos (ranked automatically by `total_views`) for Container 06 → Achievements. |
| **Social Links** | Add, edit, or delete social media URLs (Instagram, WhatsApp, Facebook, YouTube, or additional channels). |
| **Local Media & Backup** | View origin storage quota, **Export JSON Backup**, **Import JSON Backup**, **Reset to Defaults**, and **Download / Delete** IndexedDB browser-uploaded media files. |

---

## 3. Important Limitations of Browser-Local Administration

Because this project has **zero remote backend and zero remote authentication**:

1. **No Fake Authentication:** There is intentionally no password screen pretending to secure client-side JavaScript. Anyone who can access the running site in their own browser can open Studio Admin, but any changes they make affect **only their own browser's LocalStorage/IndexedDB**, never other visitors or your deployed source files.
2. **Per-Browser / Per-Device Scope:** Edits saved in Studio Admin persist across page reloads on the browser where you made them. They are **not** automatically published to other users' devices.
3. **Publishing Edits Permanently for All Visitors:**
   - Export any browser-uploaded videos/images via **Local Media & Backup → Download File** and place them into `public/media/<category>/`.
   - Export your structured data via **Local Media & Backup → Export JSON Backup**.
   - Update `src/lib/fallbackData.ts` with the finalized records and permanent `/media/...` paths, then rebuild (`npm run build`) and redeploy.
4. **Browser Data Clearing / Private Mode:** Clearing browser site data, using Incognito/Private windows, or aggressive browser eviction policies can remove LocalStorage and IndexedDB data. Always keep exported JSON backups and store permanent videos in `public/media/`.
