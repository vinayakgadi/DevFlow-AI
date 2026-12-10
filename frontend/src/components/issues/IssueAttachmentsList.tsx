import React, { useState } from 'react';
import {
  Paperclip,
  Download,
  Trash2,
  Upload,
  FileText,
  Image,
  AlertCircle,
  File,
} from 'lucide-react';
import { IssueAttachment } from '../../services/issue.service';

interface Props {
  attachments: IssueAttachment[];
  currentUserId?: string;
  onUpload: (fileName: string, mimeType: string, fileData: string) => Promise<void>;
  onDownload: (attachmentId: string, fileName: string) => Promise<void>;
  onDelete: (attachmentId: string) => Promise<void>;
}

export const IssueAttachmentsList: React.FC<Props> = ({
  attachments,
  currentUserId,
  onUpload,
  onDownload,
  onDelete,
}) => {
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('Attachment exceeds 10MB limit');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      setUploading(true);
      setError(null);
      try {
        await onUpload(file.name, file.type || 'application/octet-stream', reader.result as string);
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to upload attachment');
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read file from disk');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadClick = async (attachment: IssueAttachment) => {
    setDownloadingId(attachment.id);
    try {
      await onDownload(attachment.id, attachment.fileName);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteClick = async (attachmentId: string) => {
    if (!confirm('Are you sure you want to delete this attachment?')) return;
    setDeletingId(attachmentId);
    try {
      await onDelete(attachmentId);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Failed to delete attachment');
    } finally {
      setDeletingId(null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return Image;
    if (mimeType.includes('pdf') || mimeType.includes('text')) return FileText;
    return File;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-[#101C2C] flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-[#14B8A6]" />
          <span>Attachments & Logs ({attachments.length})</span>
        </h3>

        {/* Upload Button */}
        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs font-semibold text-[#1E293B] transition-colors">
          <Upload className="w-3.5 h-3.5 text-[#14B8A6]" />
          <span>{uploading ? 'Uploading...' : 'Add Attachment'}</span>
          <input
            type="file"
            onChange={handleFileChange}
            disabled={uploading}
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,application/json"
            className="hidden"
          />
        </label>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {attachments.length === 0 ? (
        <div className="text-center py-6 text-[#64748B] text-xs italic bg-white rounded-xl border border-[#E2E8F0]">
          No attachments or crash logs uploaded.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {attachments.map((att) => {
            const Icon = getFileIcon(att.mimeType);
            const isUploader = currentUserId === att.uploaderId;

            return (
              <div
                key={att.id}
                className="flex items-center justify-between p-3 bg-white border border-[#E2E8F0] rounded-xl hover:border-[#14B8A6]/50 transition-colors shadow-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-teal-50 text-[#0D9488] border border-teal-200 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#101C2C] truncate max-w-[180px]">
                      {att.fileName}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {formatFileSize(att.fileSize)} • {new Date(att.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleDownloadClick(att)}
                    disabled={downloadingId === att.id}
                    className="p-1.5 text-[#64748B] hover:text-[#0D9488] rounded-lg hover:bg-teal-50 transition-colors"
                    title="Download Attachment"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {isUploader && (
                    <button
                      onClick={() => handleDeleteClick(att.id)}
                      disabled={deletingId === att.id}
                      className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-red-50 transition-colors"
                      title="Delete Attachment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
