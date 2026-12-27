# SALASAR Studio — Cloudflare R2 & Hybrid Media Configuration Guide

## 1. Overview

SALASAR Studio uses a **hybrid media architecture** unified in the Neon `media_assets` table:
- **`r2_upload` (`cloudflare_r2`):** Original images and videos uploaded via `@aws-sdk/client-s3` (`backend/src/config/cloudflare.js`) into the existing Cloudflare R2 bucket **`salasar-studio-assets`**.
- **`instagram_embed` (`instagram`):** Validated official Instagram post/reel embed URLs rendered via Instagram's official responsive embed player (never scraped, never downloaded or copied into Cloudflare R2).
- **`youtube_embed` (`youtube`):** Validated official YouTube embed URLs (`youtube-nocookie.com/embed/<id>` / `youtube.com/embed/<id>`) rendered via YouTube's official responsive embed player (no raw `<iframe>` HTML, never downloaded or copied into Cloudflare R2).

---

## 2. Backend Environment Variables (`backend/.env`)

```dotenv
R2_ACCOUNT_ID=<cloudflare-account-id>
R2_ACCESS_KEY_ID=<scoped-r2-access-key-id>
R2_SECRET_ACCESS_KEY=<scoped-r2-secret-access-key>
R2_BUCKET_NAME=salasar-studio-assets
R2_ENDPOINT=https://<cloudflare-account-id>.r2.cloudflarestorage.com
R2_REGION=auto
R2_PUBLIC_BASE_URL=https://media.<your-domain.com>
```

---

## 3. Upload, Validation & Delivery Rules

- **Backend-Only Credentials:** R2 keys live exclusively in `backend/.env` / secret managers and are never exposed to `frontend/` or `VITE_*`.
- **Upload Validation:** Express enforces `requireStudioAdmin`, allowed category prefixes (`studio/`, `founder/`, `client-logos/`, `client-projects/`, `growth-reels/`, `achievements/`, `thumbnails/`, `milestone-media/`, `process-stages/`, `public-highlights/`), MIME allowlists, and size limits (`10 MB` images, `100 MB` videos) before executing `PutObjectCommand`.
- **Public vs. Private Access:** `media_assets.visibility` defaults to `'private'` and `status` defaults to `'draft'`. Private media is accessible only to authenticated admins via short-lived backend-signed URLs; published public assets deliver through `R2_PUBLIC_BASE_URL` once attached.
- **Connectivity Verification:** Re-run the non-destructive 4-step bucket check anytime via `cd backend && npm run test:r2`.
