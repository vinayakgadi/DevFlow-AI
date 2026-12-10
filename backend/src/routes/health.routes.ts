import { Router } from 'express';
import { healthCheckController } from '../controllers/health.controller';

const router = Router();

// GET /api/health
router.get('/health', healthCheckController);

export default router;
