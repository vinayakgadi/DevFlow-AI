import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AppError } from '../middlewares/errorHandler';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'attachments');

// Allowed MIME types for bug report attachments
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/zip',
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB limit

export interface StoredFile {
  fileName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
}

class StorageService {
  constructor() {
    this.ensureDirectoryExists();
  }

  private ensureDirectoryExists(): void {
    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
  }

  public validateFile(mimeType: string, size: number): void {
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new AppError(
        `File type "${mimeType}" is not permitted. Allowed types: PNG, JPEG, GIF, WEBP, PDF, TXT, JSON, CSV, ZIP.`,
        400
      );
    }

    if (size > MAX_FILE_SIZE) {
      throw new AppError(
        `File size exceeds 10MB limit. Current size: ${(size / (1024 * 1024)).toFixed(2)}MB.`,
        400
      );
    }
  }

  public async saveFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StoredFile> {
    this.validateFile(mimeType, fileBuffer.length);
    this.ensureDirectoryExists();

    // Sanitize extension and generate safe storage key
    const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    const uniqueKey = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.join(UPLOAD_DIR, uniqueKey);

    await fs.promises.writeFile(targetPath, fileBuffer);

    // Sanitize client-provided display filename
    const sanitizedOriginal = path.basename(originalName).replace(/[^\w\s.-]/gi, '_');

    return {
      fileName: sanitizedOriginal,
      storageKey: uniqueKey,
      mimeType,
      fileSize: fileBuffer.length,
    };
  }

  public getFilePath(storageKey: string): string {
    const safeKey = path.basename(storageKey);
    const fullPath = path.join(UPLOAD_DIR, safeKey);

    if (!fs.existsSync(fullPath)) {
      throw new AppError('Attachment file not found on storage', 404);
    }

    return fullPath;
  }

  public async deleteFile(storageKey: string): Promise<void> {
    try {
      const safeKey = path.basename(storageKey);
      const fullPath = path.join(UPLOAD_DIR, safeKey);
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
      }
    } catch (err) {
      console.warn(`Failed to unlink storage file ${storageKey}:`, err);
    }
  }
}

export const storageService = new StorageService();
