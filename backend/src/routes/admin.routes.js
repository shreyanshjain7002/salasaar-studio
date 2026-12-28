import { Router } from 'express';
import { createPortfolioController } from '../controllers/portfolio.controller.js';
import { createAppearanceController } from '../controllers/appearance.controller.js';
import { requireStudioAdmin as defaultRequireStudioAdmin } from '../middleware/requireStudioAdmin.js';
import { uploadSingleMediaFile } from '../middleware/upload.middleware.js';

/**
 * Administrator-only Neon CRUD routes (`/api/admin`).
 * EVERY route in this router requires a valid, active server-side admin session
 * verified by fail-closed `requireStudioAdmin`.
 */
export function createAdminRouter({
  requireStudioAdmin = defaultRequireStudioAdmin,
  portfolioModel,
  mediaModel,
  appearanceModel,
  r2Service,
} = {}) {
  const router = Router();
  const controller = createPortfolioController({ portfolioModel, mediaModel });
  const appearanceController = createAppearanceController({
    appearanceModel,
    mediaModel,
    r2Service,
  });

  // Fail-closed admin guard applied globally to every /api/admin/* endpoint
  router.use(requireStudioAdmin);

  // Full dashboard snapshot (dynamic Containers 03, 05, 06, 07 + private client records)
  router.get('/dashboard', controller.getAdminDashboard);

  // Contact Details (Container 07 singleton)
  router.put('/contact-details', controller.saveContactDetails);

  // Clients & Private Client Profiles / Project Timelines (Container 03)
  router.post('/clients', controller.createClient);
  router.patch('/clients/:id', controller.updateClient);
  router.delete('/clients/:id', controller.deleteClient);
  router.get('/clients/:clientId/private', controller.getClientPrivateData);
  router.put('/clients/:clientId/private', controller.saveClientPrivateData);
  router.put('/clients/:clientId/corridor-showcase', controller.saveClientCorridorShowcase);

  // Client Projects
  router.post('/client-projects', controller.createClientProject);
  router.patch('/client-projects/:id', controller.updateClientProject);
  router.delete('/client-projects/:id', controller.deleteClientProject);

  // Curated Public Client Highlights (Container 05)
  router.post('/client-highlights', controller.createClientPublicHighlight);
  router.patch('/client-highlights/:id', controller.updateClientPublicHighlight);
  router.delete('/client-highlights/:id', controller.deleteClientPublicHighlight);

  // Studio Hub: Growth Reels, Studio Metrics, Achievement Videos (Container 06)
  router.post('/reels', controller.createReel);
  router.patch('/reels/:id', controller.updateReel);
  router.delete('/reels/:id', controller.deleteReel);

  router.post('/metrics', controller.createMetric);
  router.patch('/metrics/:id', controller.updateMetric);
  router.delete('/metrics/:id', controller.deleteMetric);

  router.post('/metric-history', controller.createMetricHistory);
  router.patch('/metric-history/:id', controller.updateMetricHistory);
  router.delete('/metric-history/:id', controller.deleteMetricHistory);

  router.post('/platform-metrics', controller.createPlatformMetric);
  router.patch('/platform-metrics/:id', controller.updatePlatformMetric);
  router.delete('/platform-metrics/:id', controller.deletePlatformMetric);

  router.post('/achievements', controller.createAchievement);
  router.patch('/achievements/:id', controller.updateAchievement);
  router.delete('/achievements/:id', controller.deleteAchievement);

  // Social Links (Container 07)
  router.post('/social-links', controller.createSocialLink);
  router.patch('/social-links/:id', controller.updateSocialLink);
  router.delete('/social-links/:id', controller.deleteSocialLink);

  // Main Page Appearance (High-Res Background Manager + 3D PORTFOLIO Heading Colour)
  router.get('/appearance', appearanceController.getAdminAppearance);
  router.post('/appearance/background/presign', appearanceController.presignDraftBackground);
  router.post('/appearance/background/complete', appearanceController.completeDraftBackground);
  router.post(
    '/appearance/background/upload',
    uploadSingleMediaFile,
    appearanceController.uploadDraftBackground,
  );
  router.post('/appearance/background/publish', appearanceController.publishBackground);
  router.delete('/appearance/background/draft', appearanceController.discardDraftBackground);
  router.delete('/appearance/background', appearanceController.removeActiveBackground);
  router.put('/appearance/heading-color', appearanceController.updateHeadingColor);
  router.put('/appearance/fit', appearanceController.updateBackgroundFit);
  router.post('/appearance/cleanup-retry', appearanceController.retryPendingCleanup);

  return router;
}

export default createAdminRouter();
