import React from 'react';
import { IssuePriority } from '../../services/issue.service';
import { ArrowUpCircle, ArrowUp, Minus, ArrowDown } from 'lucide-react';

interface Props {
  priority: IssuePriority;
  size?: 'sm' | 'md';
}

const priorityConfig: Record<
  IssuePriority,
  { label: string; bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  URGENT: {
    label: 'Urgent Fix',
    bg: 'bg-red-50',
    text: 'text-[#DC2626]',
    border: 'border-red-200',
    icon: ArrowUpCircle,
  },
  HIGH: {
    label: 'High Priority',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: ArrowUp,
  },
  MEDIUM: {
    label: 'Medium Priority',
    bg: 'bg-teal-50',
    text: 'text-[#0D9488]',
    border: 'border-teal-200',
    icon: Minus,
  },
  LOW: {
    label: 'Low Priority',
    bg: 'bg-slate-100',
    text: 'text-[#64748B]',
    border: 'border-[#E2E8F0]',
    icon: ArrowDown,
  },
};

export const PriorityBadge: React.FC<Props> = ({ priority, size = 'md' }) => {
  const config = priorityConfig[priority] || priorityConfig.MEDIUM;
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
