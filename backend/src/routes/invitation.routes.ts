import { Router } from 'express';
import {
  getInvitationByTokenHandler,
  acceptInvitationHandler,
} from '../controllers/invitation.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// Public: Inspect invitation details by raw token
router.get('/:token', getInvitationByTokenHandler);

// Authenticated: Accept invitation with active user session
router.post('/:token/accept', authenticate, acceptInvitationHandler);

export default router;
