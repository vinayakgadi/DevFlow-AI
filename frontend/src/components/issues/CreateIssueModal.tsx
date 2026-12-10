import React, { useState, useEffect } from 'react';
import {
  X,
  Bug,
  AlertTriangle,
  Upload,
  User,
  FolderGit2,
  Monitor,
  Globe,
  HardDrive,
  FileText,
} from 'lucide-react';
import {
  issueService,
  IssueSeverity,
  IssuePriority,
  CreateIssuePayload,
  Issue,
} from '../../services/issue.service';
import { projectService, Project } from '../../services/project.service';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onIssueCreated: (issue: Issue) => void;
  defaultProjectId?: string;
  organizationId?: string;
}

export const CreateIssueModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onIssueCreated,
  defaultProjectId,
  organizationId,
}) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [members, setMembers] = useState<any[]>([]);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<IssueSeverity>('MEDIUM');
  const [priority, setPriority] = useState<IssuePriority>('MEDIUM');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [environment, setEnvironment] = useState('');
  const [browser, setBrowser] = useState('');
  const [operatingSystem, setOperatingSystem] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [actualResult, setActualResult] = useState('');

  // Attachment
  const [fileAttachment, setFileAttachment] = useState<{
    file: File;
    base64: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadProjects();
    }
  }, [isOpen, organizationId]);

  useEffect(() => {
    if (selectedProjectId) {
      loadProjectMembers(selectedProjectId);
    } else {
      setMembers([]);
    }
  }, [selectedProjectId]);

  const loadProjects = async () => {
    try {
      const res = await projectService.getProjects({ organizationId });
      setProjects(res.projects || []);
      if (!selectedProjectId && res.projects?.length > 0) {
        setSelectedProjectId(res.projects[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load projects for bug reporting modal:', err);
    }
  };

  const loadProjectMembers = async (pId: string) => {
    try {
      const res = await projectService.getProjectMembers(pId);
      setMembers(res.members || []);
    } catch (err: any) {
      console.error('Failed to load project members:', err);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('Attachment file size must be less than 10MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setFileAttachment({ file, base64 });
      setError(null);
    };
    reader.onerror = () => {
      setError('Failed to read attachment file');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Bug title is required');
      return;
    }
    if (!selectedProjectId) {
      setError('Please select an associated project');
      return;
    }
    if (!description.trim()) {
      setError('Detailed description is required');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: CreateIssuePayload = {
        title: title.trim(),
        description: description.trim(),
        projectId: selectedProjectId,
        severity,
        priority,
        assigneeId: assigneeId || null,
        environment: environment.trim() || undefined,
        browser: browser.trim() || undefined,
        operatingSystem: operatingSystem.trim() || undefined,
        stepsToReproduce: stepsToReproduce.trim() || undefined,
        expectedResult: expectedResult.trim() || undefined,
        actualResult: actualResult.trim() || undefined,
      };

      const newIssue = await issueService.createIssue(payload);

      if (fileAttachment) {
        try {
          await issueService.uploadAttachment(newIssue.id, {
            fileName: fileAttachment.file.name,
            mimeType: fileAttachment.file.type || 'application/octet-stream',
            fileData: fileAttachment.base64,
          });
        } catch (attErr) {
          console.error('Attachment upload failed after bug creation:', attErr);
        }
      }

      onIssueCreated(newIssue);
      onClose();
      resetForm();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create bug report');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setSeverity('MEDIUM');
    setPriority('MEDIUM');
    setAssigneeId('');
    setEnvironment('');
    setBrowser('');
    setOperatingSystem('');
    setStepsToReproduce('');
    setExpectedResult('');
    setActualResult('');
    setFileAttachment(null);
    setError(null);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101C2C]/50 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-3xl my-8 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-50 text-[#DC2626] border border-red-200">
              <Bug className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#101C2C]">Report New Bug</h2>
              <p className="text-xs text-[#64748B]">
                Log a reproducible defect with technical environment details
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#64748B] hover:text-[#101C2C] rounded-lg hover:bg-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-6">
          {error && (
            <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-[#DC2626] text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Project & Title */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5 flex items-center gap-1.5">
                <FolderGit2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                Project *
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.key}] {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Bug Summary / Title *
              </label>
              <input
                type="text"
                placeholder="e.g. Session expires immediately when switching tabs in Safari"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>
          </div>

          {/* Severity, Priority & Assignee */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Severity (Defect Impact)
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="LOW">Low Impact</option>
                <option value="MEDIUM">Medium Impact</option>
                <option value="HIGH">High Impact</option>
                <option value="CRITICAL">Critical / Blocker</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Priority (Fix Urgency)
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as IssuePriority)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="LOW">Low Priority</option>
                <option value="MEDIUM">Medium Priority</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent / Hotfix</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#14B8A6]" />
                Assign Developer
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId || m.id} value={m.userId || m.id}>
                    {m.user?.name || m.user?.email || 'Team Member'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Environment Details */}
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
            <h4 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              Environment & Target Information
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#1E293B] mb-1 flex items-center gap-1">
                  <Monitor className="w-3 h-3 text-[#16A34A]" /> Environment
                </label>
                <input
                  type="text"
                  placeholder="e.g. Production / Staging"
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
              <div>
                <label className="block text-xs text-[#1E293B] mb-1 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-[#2563EB]" /> Browser / Engine
                </label>
                <input
                  type="text"
                  placeholder="e.g. Chrome 122 / Safari 17.2"
                  value={browser}
                  onChange={(e) => setBrowser(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
              <div>
                <label className="block text-xs text-[#1E293B] mb-1 flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-[#F59E0B]" /> Operating System
                </label>
                <input
                  type="text"
                  placeholder="e.g. Windows 11 / macOS 14.2"
                  value={operatingSystem}
                  onChange={(e) => setOperatingSystem(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#14B8A6]" />
              Detailed Description *
            </label>
            <textarea
              rows={3}
              placeholder="Provide a comprehensive description of the malfunction, error stack trace, or buggy behavior..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
            />
          </div>

          {/* Steps to Reproduce */}
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Steps to Reproduce
            </label>
            <textarea
              rows={3}
              placeholder="1. Navigate to Project Dashboard&#10;2. Click on Kanban Board tab&#10;3. Drag task card rapidly across columns..."
              value={stepsToReproduce}
              onChange={(e) => setStepsToReproduce(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] placeholder-[#64748B] font-mono text-xs focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
            />
          </div>

          {/* Expected vs Actual Result */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#16A34A] mb-1.5">
                Expected Result
              </label>
              <textarea
                rows={2}
                placeholder="What should normally happen?"
                value={expectedResult}
                onChange={(e) => setExpectedResult(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#DC2626] mb-1.5">
                Actual Result
              </label>
              <textarea
                rows={2}
                placeholder="What actually happens or what error occurred?"
                value={actualResult}
                onChange={(e) => setActualResult(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>
          </div>

          {/* Optional Attachment */}
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Screenshot / Log Attachment (Optional, max 10MB)
            </label>
            <div className="flex items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm font-medium text-[#1E293B] transition-colors">
                <Upload className="w-4 h-4 text-[#14B8A6]" />
                <span>Choose File</span>
                <input
                  type="file"
                  onChange={handleFileChange}
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,application/json"
                  className="hidden"
                />
              </label>
              {fileAttachment && (
                <div className="flex items-center gap-2 text-xs text-[#0D9488] bg-teal-50 px-3 py-1.5 rounded-lg border border-teal-200">
                  <span>{fileAttachment.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setFileAttachment(null)}
                    className="text-[#64748B] hover:text-[#DC2626]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#14B8A6] hover:bg-[#0D9488] shadow-xs transition-colors disabled:opacity-50"
            >
              <Bug className="w-4 h-4" />
              <span>{loading ? 'Submitting Defect...' : 'Submit Bug Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
