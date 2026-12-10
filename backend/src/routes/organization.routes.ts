import { Router } from 'express';
import {
  createOrgHandler,
  getOrgsHandler,
  getOrgByIdHandler,
  addOrgMemberHandler,
} from '../controllers/organization.controller';
import {
  createInvitationHandler,
  getInvitationsHandler,
  revokeInvitationHandler,
} from '../controllers/invitation.controller';
import { authenticate, requireOrgMember } from '../middlewares/auth.middleware';

const router = Router();

// All organization routes require authentication
router.use(authenticate);

router.post('/', createOrgHandler);
router.get('/', getOrgsHandler);
router.get('/:organizationId', requireOrgMember('organizationId'), getOrgByIdHandler);
router.post('/:organizationId/members', requireOrgMember('organizationId'), addOrgMemberHandler);

// Organization invitations
router.post('/:organizationId/invitations', requireOrgMember('organizationId'), createInvitationHandler);
router.get('/:organizationId/invitations', requireOrgMember('organizationId'), getInvitationsHandler);
router.delete('/:organizationId/invitations/:invitationId', requireOrgMember('organizationId'), revokeInvitationHandler);
router.patch('/:organizationId/invitations/:invitationId/revoke', requireOrgMember('organizationId'), revokeInvitationHandler);

export default router;
