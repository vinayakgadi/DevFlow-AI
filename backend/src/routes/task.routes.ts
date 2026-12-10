import { Router } from 'express';
import {
  createTaskHandler,
  getTasksHandler,
  getTaskByIdHandler,
  updateTaskHandler,
  deleteTaskHandler,
} from '../controllers/task.controller';
import {
  createCommentHandler,
  getCommentsHandler,
  updateCommentHandler,
  deleteCommentHandler,
} from '../controllers/comment.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// All task endpoints require authentication
router.use(authenticate);

router.post('/', createTaskHandler);
router.get('/', getTasksHandler);
router.get('/:taskId', getTaskByIdHandler);
router.patch('/:taskId', updateTaskHandler);
router.put('/:taskId', updateTaskHandler);
router.delete('/:taskId', deleteTaskHandler);

// Task comments
router.get('/:taskId/comments', getCommentsHandler);
router.post('/:taskId/comments', createCommentHandler);
router.patch('/:taskId/comments/:commentId', updateCommentHandler);
router.put('/:taskId/comments/:commentId', updateCommentHandler);
router.delete('/:taskId/comments/:commentId', deleteCommentHandler);

export default router;
