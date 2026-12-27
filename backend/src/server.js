import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { env, validateStartupEnv } from './config/env.js';
import { createApiRouter } from './routes/index.js';
import healthRoutes from './routes/health.routes.js';
import { createCsrfOriginGuard } from './middleware/csrfProtection.js';
import { gzipResponseCompression } from './middleware/compression.js';
import { cleanupAbandonedTempUploads } from './middleware/upload.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { ApiError } from './utils/ApiError.js';
import { getRequestOrigin } from './utils/requestOrigin.js';
import { closeDatabasePool } from './config/database.js';

export function createApp(options = {}) {
  const app = express();

  // Trust Vercel / reverse-proxy headers (x-forwarded-proto, x-forwarded-for)
  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // Gzip compression for JSON/text responses >= 1 KB
  app.use(gzipResponseCompression());

  // Same-origin requests always pass, so the deployed site works on any of its own domains
  // (preview URLs, custom domain) even when FRONTEND_URL is stale. Other origins need listing.
  // CORS configuration (supports comma-separated allowed origins in FRONTEND_URL)
  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (
        !origin ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin) ||
        origin.toLowerCase() === getRequestOrigin(req)
      ) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(
        new ApiError(403, `Origin ${origin} is not permitted by CORS policy.`, 'CORS_ORIGIN_DENIED'),
      );
    }),
  );

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Defense-in-depth CSRF Origin/Referer guard on state-changing requests
  app.use(createCsrfOriginGuard());

  // Health & API routes
  app.use('/health', healthRoutes);
  app.use('/api', createApiRouter(options));

  // 404 & centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

// Start server only when executed directly (allows importing `app` in tests without binding a port)
const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && currentFile === process.argv[1]) {
  // Validate required environment variables at startup without printing any secret values
  const startupCheck = validateStartupEnv();
  for (const warning of startupCheck.warnings) {
    console.warn(`[SALASAR Startup Warning] ${warning}`);
  }
  for (const errMsg of startupCheck.errors) {
    console.error(`[SALASAR Startup Config Error] ${errMsg}`);
  }

  // Reap any orphaned temporary multipart files from prior crashes/aborts
  cleanupAbandonedTempUploads().catch(() => {});
  const tempCleanupInterval = setInterval(() => {
    cleanupAbandonedTempUploads().catch(() => {});
  }, 30 * 60 * 1000);
  tempCleanupInterval.unref();

  const server = app.listen(env.port, () => {
    console.log(
      `[SALASAR Backend] Server running in ${env.nodeEnv} mode on http://localhost:${env.port} (health: http://localhost:${env.port}/api/health)`,
    );
  });

  const shutdown = async (signal) => {
    console.log(`[SALASAR Backend] Received ${signal}. Shutting down gracefully...`);
    clearInterval(tempCleanupInterval);
    server.close(async () => {
      await closeDatabasePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
