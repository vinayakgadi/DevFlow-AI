import path from 'path';
import { Request, Response, NextFunction } from 'express';
import {
  addIssueAttachment,
  getAttachmentDownload,
  deleteIssueAttachment,
} from '../services/issueAttachment.service';
import { AppError } from '../middlewares/errorHandler';

export async function uploadAttachmentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const userId = req.user!.id;

    const { fileName, mimeType, fileData } = req.body;

    if (!fileName || !mimeType || !fileData) {
      throw new AppError('fileName, mimeType, and fileData (base64) are required', 400);
    }

    // Clean base64 prefix if present (e.g. "data:image/png;base64,....")
    const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    const attachment = await addIssueAttachment(
      issueId,
      userId,
      buffer,
      fileName,
      mimeType
    );

    res.status(201).json({
      success: true,
      message: 'Attachment uploaded successfully',
      data: { attachment },
    });
  } catch (error) {
    next(error);
  }
}

export async function downloadAttachmentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const attachmentId = req.params.attachmentId as string;
    const userId = req.user!.id;

    const { filePath, fileName, mimeType } = await getAttachmentDownload(
      issueId,
      attachmentId,
      userId
    );

    const safeFileName = path.basename(fileName).replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
}

export async function deleteAttachmentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const issueId = req.params.issueId as string;
    const attachmentId = req.params.attachmentId as string;
    const userId = req.user!.id;

    const result = await deleteIssueAttachment(issueId, attachmentId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
