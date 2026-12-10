import { Request, Response, NextFunction } from 'express';
import {
  createComment,
  getTaskComments,
  updateComment,
  deleteComment,
} from '../services/comment.service';
import {
  createCommentSchema,
  updateCommentSchema,
} from '../validations/comment.validation';

export async function createCommentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;
    const { content } = createCommentSchema.parse(req.body);

    const comment = await createComment(taskId, userId, content);

    res.status(201).json({
      success: true,
      message: 'Comment added',
      data: { comment },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCommentsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;

    const comments = await getTaskComments(taskId, userId);

    res.status(200).json({
      success: true,
      data: { comments },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCommentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const commentId = req.params.commentId as string;
    const userId = req.user!.id;
    const { content } = updateCommentSchema.parse(req.body);

    const comment = await updateComment(commentId, userId, content);

    res.status(200).json({
      success: true,
      message: 'Comment updated',
      data: { comment },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCommentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const commentId = req.params.commentId as string;
    const userId = req.user!.id;

    const result = await deleteComment(commentId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
