import { Router } from 'express';
import { createMediaController } from '../controllers/media.controller.js';
import { requireStudioAdmin as defaultRequireStudioAdmin } from '../middleware/requireStudioAdmin.js';
import { uploadSingleMediaFile } from '../middleware/upload.middleware.js';

export function createMediaRouter({
  requireStudioAdmin = defaultRequireStudioAdmin,
  mediaModel,
  r2Service,
} = {}) {
  const router = Router();
  const controller = createMediaController({ mediaModel, r2Service });

  // Stateless validation endpoints (no DB writes, no R2 I/O)
  router.post('/embeds/validate', controller.validateEmbed);
  router.post('/r2/validate', controller.validateR2Upload);

  // Public read-only endpoints (STRICTLY visibility = 'public' AND status = 'published')
  router.get('/embeds', controller.getPublicEmbedMedia);
  router.get('/', controller.listPublicMedia);

  // Admin-protected media & R2 upload/replace/delete endpoints (fail-closed requireStudioAdmin)
  router.post('/embeds', requireStudioAdmin, controller.createEmbedMedia);
  router.post('/r2/presign', requireStudioAdmin, controller.presignR2Upload);
  router.post('/r2/complete', requireStudioAdmin, controller.completeR2Upload);
  router.post('/r2/upload', requireStudioAdmin, uploadSingleMediaFile, controller.uploadR2Media);
  router.get('/admin', requireStudioAdmin, controller.listAdminMedia);
  router.get('/admin/:id', requireStudioAdmin, controller.getAdminMediaById);
  router.get('/admin/:id/content', requireStudioAdmin, controller.getAdminMediaContent);
  router.put(
    '/admin/:id/replace/complete',
    requireStudioAdmin,
    controller.completeReplaceR2Media,
  );
  router.put(
    '/admin/:id/replace',
    requireStudioAdmin,
    uploadSingleMediaFile,
    controller.replaceR2Media,
  );
  router.patch('/admin/:id', requireStudioAdmin, controller.updateAdminMedia);
  router.delete('/admin/:id', requireStudioAdmin, controller.deleteAdminMedia);

  // Public single-asset lookup & public content delivery placed after /embeds and /admin
  router.get('/:id/content', controller.getPublicMediaContent);
  router.get('/:id', controller.getPublicMediaById);

  return router;
}

export default createMediaRouter();
