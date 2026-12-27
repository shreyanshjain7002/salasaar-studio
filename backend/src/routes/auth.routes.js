import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { createLoginRateLimiter } from '../middleware/rateLimit.js';
import { requireStudioAdmin as defaultRequireStudioAdmin } from '../middleware/requireStudioAdmin.js';

export function createAuthRouter({
  requireStudioAdmin = defaultRequireStudioAdmin,
  authModel,
  loginRateLimiter = createLoginRateLimiter(),
  authOptions = {},
} = {}) {
  const router = Router();
  const controller = createAuthController({ authModel, ...authOptions });

  router.post('/login', loginRateLimiter, controller.login);
  router.get('/me', requireStudioAdmin, controller.me);
  router.post('/logout', controller.logout);

  return router;
}

export default createAuthRouter();
