import { Request, Response, NextFunction } from 'express';
import {
  createIssue,
  getIssues,
  getIssueById,
  updateIssue,
  updateIssueStatus,
  updateIssueAssignee,
  deleteIssue,
  getIssueAnalytics,
} from '../services/issue.service';
import { getActivities } from '../services/activity.service';
import {
  createIssueSchema,
  updateIssueSchema,
  updateIssueStatusSchema,
  updateIssueAssigneeSchema,
  issueQuerySchema,
} from '../validations/issue.validation';

export async function createIssueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = createIssueSchema.parse(req.body);

    const issue = await createIssue(userId, validated);

    res.status(201).json({
      success: true,
      message: 'Bug report created successfully',
      data: { issue },
    });
  } catch (error) {
    next(error);
  }
}

export async function getIssuesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const query = issueQuerySchema.parse(req.query);

    const result = await getIssues(userId, query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProjectIssuesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const projectId = req.params.projectId as string;
    const query = issueQuerySchema.parse({
      ...req.query,
      projectId,
    });

    const result = await getIssues(userId, query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getIssueByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;

    const issue = await getIssueById(issueId, userId);

    res.status(200).json({
      success: true,
      data: { issue },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateIssueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;
    const validated = updateIssueSchema.parse(req.body);

    const issue = await updateIssue(issueId, userId, validated);

    res.status(200).json({
      success: true,
      message: 'Issue updated successfully',
      data: { issue },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateIssueStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;
    const validated = updateIssueStatusSchema.parse(req.body);

    const issue = await updateIssueStatus(issueId, userId, validated);

    res.status(200).json({
      success: true,
      message: 'Issue status updated successfully',
      data: { issue },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateIssueAssigneeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;
    const { assigneeId } = updateIssueAssigneeSchema.parse(req.body);

    const issue = await updateIssueAssignee(issueId, userId, assigneeId || null);

    res.status(200).json({
      success: true,
      message: 'Issue assignee updated successfully',
      data: { issue },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteIssueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;

    const result = await deleteIssue(issueId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}

export async function getIssueAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const organizationId = req.query.organizationId as string | undefined;
    const projectId = req.query.projectId as string | undefined;

    const analytics = await getIssueAnalytics(userId, organizationId, projectId);

    res.status(200).json({
      success: true,
      data: { analytics },
    });
  } catch (error) {
    next(error);
  }
}

export async function getIssueActivitiesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;

    const issue = await getIssueById(issueId, userId);

    const activities = await getActivities({
      organizationId: issue.project.organizationId,
      projectId: issue.projectId,
      limit: 50,
    });

    // Filter to issue-specific activities
    const issueActivities = activities.filter((a: any) => a.issueId === issueId);

    res.status(200).json({
      success: true,
      data: { activities: issueActivities },
    });
  } catch (error) {
    next(error);
  }
}
