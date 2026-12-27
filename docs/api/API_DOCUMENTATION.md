# SALASAR Studio — Backend API Documentation

## 1. Base URL & Headers

- **Local Development Base URL:** `http://localhost:5000/api`
- **Content-Type:** `application/json` (up to `10mb` JSON payload limit)
- **CORS Policy:** Restricted to origins configured in `FRONTEND_URL` (defaults to `http://localhost:5173`) with `credentials: true`.
- **Security Headers:** Applied automatically by `helmet()`.

---

## 2. Active Endpoints

### `GET /api/health` (also aliased at `GET /health`)

Verifies that the Express server is running and reports non-sensitive boolean flags indicating whether external Neon PostgreSQL and Cloudflare R2 environment variables have been populated.

#### Response (`200 OK`)

```json
{
  "success": true,
  "status": "ok",
  "service": "salasar-studio-backend",
  "environment": "development",
  "timestamp": "2026-12-20T08:45:00.000Z",
  "uptimeSeconds": 4.218,
  "integrations": {
    "databaseConfigured": false,
    "r2Configured": false
  }
}
```

---

## 3. Centralized Error Format

All `4xx` and `5xx` errors return a uniform JSON envelope produced by `backend/src/middleware/errorHandler.js`:

```json
{
  "success": false,
  "error": {
    "code": "ROUTE_NOT_FOUND",
    "message": "Route not found: GET /api/unknown"
  }
}
```

*(Stack traces are included only when `NODE_ENV` is not `production`.)*

---

## 4. Planned Portfolio Resource Namespaces

When Neon PostgreSQL and Cloudflare R2 endpoints are wired into `backend/src/routes/`:

- `/api/studio-profile` — Studio identity, philosophy, and founder metadata
- `/api/services` & `/api/service-categories` — Five service categories & 24 services (Container 02)
- `/api/clients`, `/api/client-profiles`, `/api/client-projects` — Ten client showcases & journeys (Containers 03 & 05)
- `/api/process-stages` — Five process zones (Container 04)
- `/api/reels`, `/api/metrics`, `/api/achievements` — Studio Hub collections (Container 06)
- `/api/social-links`, `/api/contact-details` — Social blocks & contact details (Container 07)
- `/api/media` — Authenticated Cloudflare R2 upload & asset management endpoints
