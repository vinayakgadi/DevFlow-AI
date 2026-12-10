import { Request, Response, NextFunction } from 'express';
import {
  listNotificationsQuerySchema,
  updateNotificationPreferencesSchema,
} from '../validations/notification.validation';
import {
  deleteUserNotification,
  getUnreadNotificationCount,
  getUserNotificationPreferences,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateUserNotificationPreferences,
} from '../services/notification.service';

export async function listNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = listNotificationsQuerySchema.parse(req.query);
    const result = await listUserNotifications(req.user!.id, query);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function unreadCountHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = (req.query.organizationId as string | undefined) || undefined;
    const result = await getUnreadNotificationCount(req.user!.id, organizationId);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationReadHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const notification = await markNotificationRead(req.user!.id, String(req.params.id));
    res.status(200).json({ success: true, data: { notification } });
  } catch (err) {
    next(err);
  }
}

export async function markAllReadHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = (req.body?.organizationId as string | undefined) || undefined;
    const result = await markAllNotificationsRead(req.user!.id, organizationId);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function deleteNotificationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const removed = await deleteUserNotification(req.user!.id, String(req.params.id));
    res.status(200).json({ success: true, data: { removed } });
  } catch (err) {
    next(err);
  }
}

export async function getPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const preferences = await getUserNotificationPreferences(req.user!.id);
    res.status(200).json({ success: true, data: { preferences } });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = updateNotificationPreferencesSchema.parse(req.body);
    const preferences = await updateUserNotificationPreferences(req.user!.id, input);
    res.status(200).json({ success: true, data: { preferences } });
  } catch (err) {
    next(err);
  }
}
