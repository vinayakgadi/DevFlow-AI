import { Request, Response, NextFunction } from 'express';
import {
  getUserProfile,
  updateUserProfile,
  changePassword,
} from '../services/user.service';
import {
  updateProfileSchema,
  changePasswordSchema,
} from '../validations/auth.validation';
import { clearRefreshTokenCookie } from '../utils/cookie';

export async function getProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const profile = await getUserProfile(userId);

    res.status(200).json({
      success: true,
      data: { profile },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = updateProfileSchema.parse(req.body);

    const updated = await updateUserProfile(userId, validated);

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: { profile: updated },
    });
  } catch (error) {
    next(error);
  }
}

export async function changePasswordHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = changePasswordSchema.parse(req.body);

    const result = await changePassword(userId, validated);

    clearRefreshTokenCookie(res);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
