import React from 'react';
import {
  Clock,
  Activity,
  User,
  CheckCircle2,
  AlertCircle,
  Tag,
  Paperclip,
  MessageSquare,
} from 'lucide-react';

interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  details?: any;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

interface Props {
  activities: ActivityItem[];
  loading?: boolean;
}

export const IssueActivityTimeline: React.FC<Props> = ({ activities, loading }) => {
  if (loading) {
    return (
      <div className="py-8 text-center text-[#64748B] text-xs">
        Loading activity timeline...
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="py-8 text-center text-[#64748B] text-xs italic bg-white rounded-xl border border-[#E2E8F0]">
        No logged activities for this bug report yet.
      </div>
    );
  }

  const getActionDetails = (item: ActivityItem) => {
    const stringDetails = typeof item.details === 'string' ? item.details : null;

    switch (item.action) {
      case 'ISSUE_CREATED':
        return {
          icon: AlertCircle,
          color: 'text-[#DC2626] bg-red-50 border-red-200',
          text: stringDetails || 'reported this defect',
        };
      case 'ISSUE_STATUS_CHANGED':
        return {
          icon: CheckCircle2,
          color: 'text-[#16A34A] bg-green-50 border-green-200',
          text:
            stringDetails ||
            `changed status from ${item.details?.from || 'previous'} to ${item.details?.to || 'new'}`,
        };
      case 'ISSUE_ASSIGNEE_UPDATED':
        return {
          icon: User,
          color: 'text-[#0D9488] bg-teal-50 border-teal-200',
          text:
            stringDetails ||
            (item.details?.to ? 'reassigned bug to developer' : 'unassigned bug'),
        };
      case 'ISSUE_UPDATED':
        return {
          icon: Tag,
          color: 'text-amber-700 bg-amber-50 border-amber-200',
          text: stringDetails || 'updated issue attributes',
        };
      case 'ISSUE_COMMENT_ADDED':
        return {
          icon: MessageSquare,
          color: 'text-[#2563EB] bg-blue-50 border-blue-200',
          text:
            stringDetails ||
            (item.details?.isInvestigationNote
              ? 'added an investigation finding note'
              : 'commented on the issue'),
        };
      case 'ISSUE_ATTACHMENT_UPLOADED':
        return {
          icon: Paperclip,
          color: 'text-[#101C2C] bg-slate-100 border-[#E2E8F0]',
          text:
            stringDetails ||
            `uploaded attachment "${item.details?.fileName || 'file'}"`,
        };
      default:
        return {
          icon: Activity,
          color: 'text-[#64748B] bg-slate-100 border-[#E2E8F0]',
          text: stringDetails || 'performed an update',
        };
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold text-[#101C2C] flex items-center gap-2">
        <Activity className="w-4 h-4 text-[#14B8A6]" />
        <span>Lifecycle Audit Trail ({activities.length})</span>
      </h3>

      <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E2E8F0]">
        {activities.map((act) => {
          const meta = getActionDetails(act);
          const Icon = meta.icon;

          return (
            <div key={act.id} className="relative flex items-start gap-3">
              {/* Dot */}
              <div
                className={`absolute -left-6 mt-1 w-5 h-5 rounded-full flex items-center justify-center border ${meta.color}`}
              >
                <Icon className="w-3 h-3" />
              </div>

              {/* Event Body */}
              <div className="flex-1 bg-white border border-[#E2E8F0] rounded-xl p-3 text-xs shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-[#101C2C]">{act.user.name}</span>
                  <span className="text-[#64748B] flex items-center gap-1 text-[11px]">
                    <Clock className="w-3 h-3" />
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-[#1E293B]">
                  {meta.text}
                  {act.details?.reason && (
                    <span className="block mt-1.5 font-mono text-[11px] text-[#64748B] bg-[#F8FAFC] p-1.5 rounded border border-[#E2E8F0]">
                      Reason: "{act.details.reason}"
                    </span>
                  )}
                  {act.details?.resolutionDetails && (
                    <span className="block mt-1.5 font-mono text-[11px] text-[#16A34A] bg-green-50 p-1.5 rounded border border-green-200">
                      Resolution: {act.details.resolutionDetails}
                    </span>
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
