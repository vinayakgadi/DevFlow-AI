import { Router } from 'express';
import healthRoutes from './health.routes';
import readinessRoutes from './readiness.routes';
import authRoutes from './auth.routes';
import orgRoutes from './organization.routes';
import userRoutes from './user.routes';
import projectRoutes from './project.routes';
import taskRoutes from './task.routes';
import sprintRoutes from './sprint.routes';
import activityRoutes from './activity.routes';
import invitationRoutes from './invitation.routes';
import issueRoutes from './issue.routes';
import aiRoutes from './ai.routes';
import githubRoutes from './github.routes';
import analyticsRoutes from './analytics.routes';
import notificationRoutes from './notification.routes';

const rootRouter = Router();

// Mount all API endpoints under /api
rootRouter.use('/', healthRoutes);
rootRouter.use('/health/ready', readinessRoutes);
rootRouter.use('/auth', authRoutes);
rootRouter.use('/organizations', orgRoutes);
rootRouter.use('/users', userRoutes);
rootRouter.use('/projects', projectRoutes);
rootRouter.use('/tasks', taskRoutes);
rootRouter.use('/sprints', sprintRoutes);
rootRouter.use('/activities', activityRoutes);
rootRouter.use('/invitations', invitationRoutes);
rootRouter.use('/issues', issueRoutes);
rootRouter.use('/ai', aiRoutes);
rootRouter.use('/github', githubRoutes);
rootRouter.use('/analytics', analyticsRoutes);
rootRouter.use('/notifications', notificationRoutes);

export default rootRouter;
