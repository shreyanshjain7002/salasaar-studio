import { Router } from 'express';
import {
  getDatabaseHealth,
  getHealth,
  getR2Health,
} from '../controllers/health.controller.js';

const router = Router();

router.get('/', getHealth);
router.get('/database', getDatabaseHealth);
router.get('/r2', getR2Health);

export default router;
