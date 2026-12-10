import { Request, Response, NextFunction } from 'express';
import {
  addIssueComment,
  getIssueComments,
  updateIssueComment,
  deleteIssueComment,
} from '../services/issueComment.service';
import {
  createIssueCommentSchema,
  updateIssueCommentSchema,
} from '../validations/issue.validation';

export async function createIssueCommentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;
    const { content, isInvestigationNote } = createIssueCommentSchema.parse(req.body);

    const comment = await addIssueComment(issueId, userId, content, isInvestigationNote);

    res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: { comment },
    });
  } catch (error) {
    next(error);
  }
}

export async function getIssueCommentsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;

    const comments = await getIssueComments(issueId, userId);

    res.status(200).json({
      success: true,
      data: { comments },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateIssueCommentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const commentId = req.params.commentId as string;
    const userId = req.user!.id;
    const { content } = updateIssueCommentSchema.parse(req.body);

    const comment = await updateIssueComment(commentId, userId, content);

    res.status(200).json({
      success: true,
      message: 'Comment updated successfully',
      data: { comment },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteIssueCommentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const commentId = req.params.commentId as string;
    const userId = req.user!.id;

    const result = await deleteIssueComment(commentId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
