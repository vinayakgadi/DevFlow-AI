import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import {
  exportBugAnalyticsCsvHandler,
  exportProjectAnalyticsCsvHandler,
  exportSprintAnalyticsCsvHandler,
  exportTaskReportsCsvHandler,
  exportTeamWorkloadCsvHandler,
  getBugAnalyticsHandler,
  getProjectAnalyticsHandler,
  getSprintAnalyticsHandler,
  getTeamAnalyticsHandler,
} from '../controllers/analytics.controller';

const router = Router();

router.use(authenticate);

router.get('/projects', getProjectAnalyticsHandler);
router.get('/sprints', getSprintAnalyticsHandler);
router.get('/team', getTeamAnalyticsHandler);
router.get('/bugs', getBugAnalyticsHandler);

// CSV Export endpoints
router.get('/export/projects', exportProjectAnalyticsCsvHandler);
router.get('/export/tasks', exportTaskReportsCsvHandler);
router.get('/export/sprints', exportSprintAnalyticsCsvHandler);
router.get('/export/team', exportTeamWorkloadCsvHandler);
router.get('/export/bugs', exportBugAnalyticsCsvHandler);

export default router;
