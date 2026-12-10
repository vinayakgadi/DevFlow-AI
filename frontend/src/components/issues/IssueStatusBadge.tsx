import React from 'react';
import { IssueStatus } from '../../services/issue.service';
import { AlertCircle, Clock, CheckCircle2, XCircle, RotateCcw, Eye } from 'lucide-react';

interface Props {
  status: IssueStatus;
  size?: 'sm' | 'md';
}

const statusConfig: Record<
  IssueStatus,
  { label: string; bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  OPEN: {
    label: 'Open',
    bg: 'bg-blue-50',
    text: 'text-[#2563EB]',
    border: 'border-blue-200',
    icon: AlertCircle,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    bg: 'bg-teal-50',
    text: 'text-[#0D9488]',
    border: 'border-teal-200',
    icon: Clock,
  },
  IN_REVIEW: {
    label: 'In Review',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: Eye,
  },
  RESOLVED: {
    label: 'Resolved',
    bg: 'bg-green-50',
    text: 'text-[#16A34A]',
    border: 'border-green-200',
    icon: CheckCircle2,
  },
  CLOSED: {
    label: 'Closed',
    bg: 'bg-slate-100',
    text: 'text-[#64748B]',
    border: 'border-[#E2E8F0]',
    icon: XCircle,
  },
  REOPENED: {
    label: 'Reopened',
    bg: 'bg-red-50',
    text: 'text-[#DC2626]',
    border: 'border-red-200',
    icon: RotateCcw,
  },
};

export const IssueStatusBadge: React.FC<Props> = ({ status, size = 'md' }) => {
  const config = statusConfig[status] || statusConfig.OPEN;
  const Icon = config.icon;

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs font-medium';
  const iconSize = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeClasses}`}
    >
      <Icon className={iconSize} />
      <span>{config.label}</span>
    </span>
  );
};
