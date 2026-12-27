# SALASAR Studio — Backend Setup Guide

## 1. Technology Stack

- **Runtime:** Node.js 20+ (ES Modules enabled via `"type": "module"`)
- **HTTP Framework:** Express (`express`)
- **Security & CORS:** `helmet`, `cors`
- **Environment Management:** `dotenv`
- **Database Driver (Prepared):** `pg` (`Pool` for Neon PostgreSQL)
- **Object Storage SDK (Prepared):** `@aws-sdk/client-s3` (S3-compatible client for Cloudflare R2)

---

## 2. Directory Layout (`backend/`)

```text
backend/
├── src/
│   ├── config/
│   │   ├── env.js              # Loads backend/.env & exports typed frozen configuration
│   │   ├── database.js         # Lazy Neon PostgreSQL pg.Pool factory (no eager connect on boot)
│   │   └── r2.js               # Lazy Cloudflare R2 S3Client factory (no eager connect on boot)
│   ├── controllers/
│   │   └── health.controller.js # Health check handler
│   ├── routes/
│   │   ├── health.routes.js    # /health route definition
│   │   └── index.js            # Root /api router aggregator
│   ├── middleware/
│   │   └── errorHandler.js     # 404 handler & centralized JSON error handler
│   ├── services/               # Business logic & database/R2 orchestration services
│   ├── models/                 # Data access & query modules
│   ├── utils/
│   │   └── ApiError.js         # Operational HTTP error class & asyncHandler wrapper
│   └── server.js               # Express app factory, middleware pipeline, and HTTP listener
├── tests/                      # Backend API & integration tests
├── .env                        # Local runtime environment (git-ignored)
├── .env.example                # Documented backend environment template
├── .gitignore                  # Backend-scoped secret & artifact ignores
└── package.json                # Backend dependencies & scripts
```

---

## 3. Environment Configuration

Copy `backend/.env.example` to `backend/.env` and review the variables:

| Variable | Default / Format | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Runtime mode (`development`, `production`, `test`) |
| `PORT` | `5000` | HTTP port bound by Express |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin(s) (comma-separated supported) |
| `DATABASE_URL` | *(empty until Neon ready)* | Neon PostgreSQL SSL connection string |
| `R2_ACCOUNT_ID` | *(empty until R2 ready)* | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | *(empty until R2 ready)* | Cloudflare R2 S3 API access key ID |
| `R2_SECRET_ACCESS_KEY` | *(empty until R2 ready)* | Cloudflare R2 S3 API secret key |
| `R2_BUCKET_NAME` | *(empty until R2 ready)* | Target R2 bucket name |
| `R2_ENDPOINT` | *(empty until R2 ready)* | `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_REGION` | `auto` | R2 region identifier (`auto`) |
| `R2_PUBLIC_BASE_URL` | *(empty until R2 ready)* | Public CDN / custom domain prefix for media assets |

---

## 4. Setup & Commands

Run all backend commands from the `backend/` directory:

```bash
cd backend

# 1. Install dependencies
npm install

# 2. Ensure backend/.env exists
cp .env.example .env

# 3. Start development server with automatic file watching
npm run dev

# 4. Start server in standard production mode
npm start

# 5. Verify health endpoint
curl http://localhost:5000/api/health
```
