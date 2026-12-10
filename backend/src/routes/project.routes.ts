import { Router } from 'express';
import {
  createProjectHandler,
  getProjectsHandler,
  getProjectByIdHandler,
  updateProjectHandler,
  deleteProjectHandler,
  getMembersHandler,
  addMemberHandler,
  removeMemberHandler,
} from '../controllers/project.controller';
import {
  createSprintHandler,
  getProjectSprintsHandler,
} from '../controllers/sprint.controller';
import { getProjectIssuesHandler } from '../controllers/issue.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// All project endpoints require authentication
router.use(authenticate);

router.post('/', createProjectHandler);
router.get('/', getProjectsHandler);
router.get('/:projectId', getProjectByIdHandler);
router.patch('/:projectId', updateProjectHandler);
router.put('/:projectId', updateProjectHandler);
router.delete('/:projectId', deleteProjectHandler);

// Project member management
router.get('/:projectId/members', getMembersHandler);
router.post('/:projectId/members', addMemberHandler);
router.delete('/:projectId/members/:userId', removeMemberHandler);

// Sprints scoped to project
router.post('/:projectId/sprints', createSprintHandler);
router.get('/:projectId/sprints', getProjectSprintsHandler);

// Issues scoped to project
router.get('/:projectId/issues', getProjectIssuesHandler);

export default router;
