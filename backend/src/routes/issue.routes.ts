import { Router } from 'express';
import {
  createIssueHandler,
  getIssuesHandler,
  getIssueByIdHandler,
  updateIssueHandler,
  updateIssueStatusHandler,
  updateIssueAssigneeHandler,
  deleteIssueHandler,
  getIssueAnalyticsHandler,
  getIssueActivitiesHandler,
} from '../controllers/issue.controller';
import {
  createIssueCommentHandler,
  getIssueCommentsHandler,
  updateIssueCommentHandler,
  deleteIssueCommentHandler,
} from '../controllers/issueComment.controller';
import {
  uploadAttachmentHandler,
  downloadAttachmentHandler,
  deleteAttachmentHandler,
} from '../controllers/issueAttachment.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// All issue endpoints require authentication
router.use(authenticate);

// Analytics
router.get('/analytics/summary', getIssueAnalyticsHandler);

// Issue CRUD
router.post('/', createIssueHandler);
router.get('/', getIssuesHandler);
router.get('/:issueId', getIssueByIdHandler);
router.patch('/:issueId', updateIssueHandler);
router.put('/:issueId', updateIssueHandler);
router.delete('/:issueId', deleteIssueHandler);

// Status & Assignee specialized updates
router.patch('/:issueId/status', updateIssueStatusHandler);
router.put('/:issueId/status', updateIssueStatusHandler);
router.patch('/:issueId/assignee', updateIssueAssigneeHandler);
router.put('/:issueId/assignee', updateIssueAssigneeHandler);

// Comments
router.get('/:issueId/comments', getIssueCommentsHandler);
router.post('/:issueId/comments', createIssueCommentHandler);
router.patch('/:issueId/comments/:commentId', updateIssueCommentHandler);
router.put('/:issueId/comments/:commentId', updateIssueCommentHandler);
router.delete('/:issueId/comments/:commentId', deleteIssueCommentHandler);

// Activity
router.get('/:issueId/activity', getIssueActivitiesHandler);
router.get('/:issueId/activities', getIssueActivitiesHandler);

// Attachments
router.post('/:issueId/attachments', uploadAttachmentHandler);
router.get('/:issueId/attachments/:attachmentId/download', downloadAttachmentHandler);
router.delete('/:issueId/attachments/:attachmentId', deleteAttachmentHandler);

export default router;
