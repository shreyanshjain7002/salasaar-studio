import { Router } from 'express';
import {
  getDatabaseHealth,
  getHealth,
  getR2Health,
} from '../controllers/health.controller.js';
import { requireStudioAdmin } from '../middleware/requireStudioAdmin.js';

const router = Router();

router.get('/', getHealth);
// Detailed diagnostics expose role names and hostnames, so they need an admin session
router.get('/database', requireStudioAdmin, getDatabaseHealth);
router.get('/r2', requireStudioAdmin, getR2Health);

export default router;
