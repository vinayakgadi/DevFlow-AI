import { Router } from 'express';
import {
  getSprintByIdHandler,
  updateSprintHandler,
  deleteSprintHandler,
  addSprintTasksHandler,
  removeSprintTaskHandler,
} from '../controllers/sprint.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// All sprint endpoints require authentication
router.use(authenticate);

router.get('/:sprintId', getSprintByIdHandler);
router.patch('/:sprintId', updateSprintHandler);
router.put('/:sprintId', updateSprintHandler);
router.delete('/:sprintId', deleteSprintHandler);

// Sprint task operations
router.post('/:sprintId/tasks', addSprintTasksHandler);
router.delete('/:sprintId/tasks/:taskId', removeSprintTaskHandler);

export default router;
