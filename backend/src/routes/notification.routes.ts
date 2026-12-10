import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import {
  deleteNotificationHandler,
  getPreferencesHandler,
  listNotificationsHandler,
  markAllReadHandler,
  markNotificationReadHandler,
  unreadCountHandler,
  updatePreferencesHandler,
} from '../controllers/notification.controller';

const router = Router();

router.use(authenticate);

router.get('/', listNotificationsHandler);
router.get('/unread-count', unreadCountHandler);
router.get('/preferences', getPreferencesHandler);
router.put('/preferences', updatePreferencesHandler);
router.post('/mark-all-read', markAllReadHandler);
router.patch('/:id/read', markNotificationReadHandler);
router.delete('/:id', deleteNotificationHandler);

export default router;
