import { Router } from 'express';
import { createPortfolioController } from '../controllers/portfolio.controller.js';
import { createAppearanceController } from '../controllers/appearance.controller.js';

/**
 * Public read-only portfolio routes (`/api/portfolio`).
 * Strictly serves published, active, explicitly public portfolio data and curated
 * Container 05 highlights. Never exposes private `client_profiles` or `project_timelines`.
 */
export function createPortfolioRouter({ portfolioModel, appearanceModel } = {}) {
  const router = Router();
  const controller = createPortfolioController({ portfolioModel });
  const appearanceController = createAppearanceController({ appearanceModel });

  router.get('/public', controller.getPublicPortfolio);
  router.get('/dashboard', controller.getPublicDashboard);
  router.get('/appearance', appearanceController.getPublicAppearance);
  router.get('/highlights', controller.getPublicClientHighlights);
  router.get('/clients/:clientId/highlights', controller.getPublicClientHighlights);

  return router;
}

export default createPortfolioRouter();
