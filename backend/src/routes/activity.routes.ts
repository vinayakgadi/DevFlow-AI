import { Router } from 'express';
import { getActivitiesHandler } from '../controllers/activity.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);
router.get('/', getActivitiesHandler);

export default router;
