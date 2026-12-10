import React from 'react';
import { IssueSeverity } from '../../services/issue.service';
import { Flame, AlertTriangle, Info, ShieldAlert } from 'lucide-react';

interface Props {
  severity: IssueSeverity;
  size?: 'sm' | 'md';
}

const severityConfig: Record<
  IssueSeverity,
  { label: string; bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  CRITICAL: {
    label: 'Critical Impact',
    bg: 'bg-red-50',
    text: 'text-[#DC2626]',
    border: 'border-red-200',
    icon: Flame,
  },
  HIGH: {
    label: 'High Impact',
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    icon: ShieldAlert,
  },
  MEDIUM: {
    label: 'Medium Impact',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: AlertTriangle,
  },
  LOW: {
    label: 'Low Impact',
    bg: 'bg-blue-50',
    text: 'text-[#2563EB]',
    border: 'border-blue-200',
    icon: Info,
  },
};

export const SeverityBadge: React.FC<Props> = ({ severity, size = 'md' }) => {
  const config = severityConfig[severity] || severityConfig.MEDIUM;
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
