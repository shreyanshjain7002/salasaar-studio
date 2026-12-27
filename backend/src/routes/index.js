import { Router } from 'express';
import healthRoutes from './health.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createMediaRouter } from './media.routes.js';
import { createPortfolioRouter } from './portfolio.routes.js';
import { createAdminRouter } from './admin.routes.js';

export function createApiRouter(options = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRouter(options));
  router.use('/portfolio', createPortfolioRouter(options));
  router.use('/admin', createAdminRouter(options));
  router.use('/media', createMediaRouter(options));

  return router;
}

export default createApiRouter();
