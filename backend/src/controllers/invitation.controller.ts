import { Request, Response, NextFunction } from 'express';
import {
  createInvitation,
  getOrganizationInvitations,
  revokeInvitation,
  getInvitationByToken,
  acceptInvitation,
} from '../services/invitation.service';
import {
  createInvitationSchema,
} from '../validations/invitation.validation';

export async function createInvitationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.params.organizationId as string;
    const invitedById = req.user!.id;
    const validated = createInvitationSchema.parse(req.body);

    const result = await createInvitation(organizationId, invitedById, validated);

    res.status(201).json({
      success: true,
      message: 'Invitation created successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getInvitationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.params.organizationId as string;
    const userId = req.user!.id;

    const invitations = await getOrganizationInvitations(organizationId, userId);

    res.status(200).json({
      success: true,
      data: { invitations },
    });
  } catch (error) {
    next(error);
  }
}

export async function revokeInvitationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.params.organizationId as string;
    const invitationId = req.params.invitationId as string;
    const userId = req.user!.id;

    const result = await revokeInvitation(organizationId, invitationId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.invitation,
    });
  } catch (error) {
    next(error);
  }
}

export async function getInvitationByTokenHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.params.token as string;
    const invitation = await getInvitationByToken(token);

    res.status(200).json({
      success: true,
      data: { invitation },
    });
  } catch (error) {
    next(error);
  }
}

export async function acceptInvitationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.params.token as string;
    const acceptingUserId = req.user!.id;

    const result = await acceptInvitation(token, acceptingUserId);

    res.status(200).json({
      success: true,
      message: result.message,
      data: {
        organization: result.organization,
        member: result.member,
      },
    });
  } catch (error) {
    next(error);
  }
}
