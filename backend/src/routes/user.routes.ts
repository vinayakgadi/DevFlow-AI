import { Router } from 'express';
import {
  getProfileHandler,
  updateProfileHandler,
  changePasswordHandler,
} from '../controllers/user.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// All user routes require authentication
router.use(authenticate);

router.get('/profile', getProfileHandler);
router.patch('/profile', updateProfileHandler);
router.patch('/change-password', changePasswordHandler);

export default router;
