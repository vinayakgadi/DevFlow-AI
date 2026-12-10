import { OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { storageService } from './storage.service';
import { logActivity } from './activity.service';

export async function addIssueAttachment(
  issueId: string,
  userId: string,
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string
) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { project: { select: { organizationId: true, id: true } } },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to issue', 403);
  }

  // Save to secure disk storage
  const stored = await storageService.saveFile(fileBuffer, originalName, mimeType);

  const attachment = await prisma.issueAttachment.create({
    data: {
      issueId,
      uploaderId: userId,
      fileName: stored.fileName,
      storageKey: stored.storageKey,
      mimeType: stored.mimeType,
      fileSize: stored.fileSize,
    },
    include: {
      uploader: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.project.id,
    issueId: issue.id,
    userId,
    action: 'ATTACHMENT_ADDED',
    details: `Attached file "${stored.fileName}" to ${issue.issueKey}`,
  });

  return attachment;
}

export async function getAttachmentDownload(
  issueId: string,
  attachmentId: string,
  userId: string
) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { project: { select: { organizationId: true } } },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to attachment', 403);
  }

  const attachment = await prisma.issueAttachment.findFirst({
    where: { id: attachmentId, issueId },
  });

  if (!attachment) {
    throw new AppError('Attachment not found', 404);
  }

  const filePath = storageService.getFilePath(attachment.storageKey);

  return {
    filePath,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
  };
}

export async function deleteIssueAttachment(
  issueId: string,
  attachmentId: string,
  userId: string
) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { project: { select: { organizationId: true, id: true } } },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  const attachment = await prisma.issueAttachment.findFirst({
    where: { id: attachmentId, issueId },
  });

  if (!attachment) {
    throw new AppError('Attachment not found', 404);
  }

  const canDelete =
    attachment.uploaderId === userId ||
    membership.role === OrgRole.PROJECT_MANAGER ||
    membership.role === OrgRole.SUPER_ADMIN;

  if (!canDelete) {
    throw new AppError('Forbidden: You do not have permission to delete this attachment', 403);
  }

  // Delete from disk and DB
  await storageService.deleteFile(attachment.storageKey);
  await prisma.issueAttachment.delete({ where: { id: attachmentId } });

  return { message: 'Attachment deleted successfully' };
}
