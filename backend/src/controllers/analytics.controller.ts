import { Request, Response, NextFunction } from 'express';
import { analyticsFilterSchema } from '../validations/analytics.validation';
import {
  getBugAnalytics,
  getProjectAnalytics,
  getSprintAnalytics,
  getTeamAnalytics,
} from '../services/analytics.service';
import {
  exportBugAnalyticsCsv,
  exportProjectAnalyticsCsv,
  exportSprintAnalyticsCsv,
  exportTaskReportsCsv,
  exportTeamWorkloadCsv,
} from '../services/analyticsExport.service';

function sendCsvResponse(res: Response, filenamePrefix: string, csvContent: string): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${filenamePrefix}-${dateStamp}.csv"`
  );
  res.status(200).send(csvContent);
}

export async function getProjectAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const data = await getProjectAnalytics(req.user!.id, filter);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getSprintAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      sprintId: req.query.sprintId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const data = await getSprintAnalytics(req.user!.id, filter);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getTeamAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const data = await getTeamAnalytics(req.user!.id, filter);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getBugAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const data = await getBugAnalytics(req.user!.id, filter);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function exportProjectAnalyticsCsvHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const csv = await exportProjectAnalyticsCsv(req.user!.id, filter);
    sendCsvResponse(res, 'devflow-project-analytics', csv);
  } catch (err) {
    next(err);
  }
}

export async function exportTaskReportsCsvHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      sprintId: req.query.sprintId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const csv = await exportTaskReportsCsv(req.user!.id, filter);
    sendCsvResponse(res, 'devflow-task-reports', csv);
  } catch (err) {
    next(err);
  }
}

export async function exportSprintAnalyticsCsvHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      sprintId: req.query.sprintId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const csv = await exportSprintAnalyticsCsv(req.user!.id, filter);
    sendCsvResponse(res, 'devflow-sprint-analytics', csv);
  } catch (err) {
    next(err);
  }
}

export async function exportTeamWorkloadCsvHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const csv = await exportTeamWorkloadCsv(req.user!.id, filter);
    sendCsvResponse(res, 'devflow-team-workload', csv);
  } catch (err) {
    next(err);
  }
}

export async function exportBugAnalyticsCsvHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = analyticsFilterSchema.parse({
      organizationId: req.query.organizationId,
      projectId: req.query.projectId || undefined,
      startDate: req.query.startDate || undefined,
      endDate: req.query.endDate || undefined,
    });
    const csv = await exportBugAnalyticsCsv(req.user!.id, filter);
    sendCsvResponse(res, 'devflow-bug-analytics', csv);
  } catch (err) {
    next(err);
  }
}
