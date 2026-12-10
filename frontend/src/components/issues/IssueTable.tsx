import React from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  Paperclip,
  User,
  Clock,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { Issue } from '../../services/issue.service';
import { IssueStatusBadge } from './IssueStatusBadge';
import { SeverityBadge } from './SeverityBadge';
import { PriorityBadge } from './PriorityBadge';

interface Props {
  issues: Issue[];
  loading?: boolean;
}

export const IssueTable: React.FC<Props> = ({ issues, loading }) => {
  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-[#14B8A6] border-t-transparent mb-4" />
        <p className="text-[#64748B] text-sm">Loading issue tracker data...</p>
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-[#101C2C] mb-1">No bugs reported</h3>
        <p className="text-xs text-[#64748B] max-w-sm mx-auto">
          No defects match the selected filters or no issues have been reported for this project.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
              <th className="py-3 px-3">Issue Key & Title</th>
              <th className="py-3 px-2.5 hidden xl:table-cell">Project</th>
              <th className="py-3 px-2.5">Status</th>
              <th className="py-3 px-2.5">Severity</th>
              <th className="py-3 px-2.5">Priority</th>
              <th className="py-3 px-2.5 hidden md:table-cell">Assignee</th>
              <th className="py-3 px-2.5 hidden lg:table-cell">Updated</th>
              <th className="py-3 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-sm">
            {issues.map((issue) => (
              <tr
                key={issue.id}
                className="hover:bg-[#F8FAFC] transition-colors group"
              >
                {/* Key & Title */}
                <td className="py-3.5 px-3">
                  <div className="flex items-start gap-2">
                    <span className="inline-block px-2 py-0.5 rounded font-mono text-xs font-semibold bg-teal-50 text-[#0D9488] border border-teal-200 shrink-0 mt-0.5">
                      {issue.issueKey}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <Link
                        to={`/issues/${issue.id}`}
                        className="font-semibold text-[#101C2C] hover:text-[#0D9488] transition-colors line-clamp-1 group-hover:underline"
                      >
                        {issue.title}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span className="xl:hidden inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
                          {issue.project.name}
                        </span>
                        {issue._count && issue._count.comments > 0 && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-slate-400" />
                            {issue._count.comments}
                          </span>
                        )}
                        {issue._count && issue._count.attachments > 0 && (
                          <span className="flex items-center gap-1">
                            <Paperclip className="w-3 h-3 text-slate-400" />
                            {issue._count.attachments}
                          </span>
                        )}
                        {issue.environment && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] text-[#64748B] font-mono">
                            {issue.environment}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Project */}
                <td className="py-3.5 px-2.5 hidden xl:table-cell whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#1E293B]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
                    {issue.project.name}
                  </span>
                </td>

                {/* Status */}
                <td className="py-3.5 px-2.5 whitespace-nowrap">
                  <IssueStatusBadge status={issue.status} size="sm" />
                </td>

                {/* Severity */}
                <td className="py-3.5 px-2.5 whitespace-nowrap">
                  <SeverityBadge severity={issue.severity} size="sm" />
                </td>

                {/* Priority */}
                <td className="py-3.5 px-2.5 whitespace-nowrap">
                  <PriorityBadge priority={issue.priority} size="sm" />
                </td>

                {/* Assignee */}
                <td className="py-3.5 px-2.5 hidden md:table-cell whitespace-nowrap">
                  {issue.assignee ? (
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-[#101C2C] text-[#14B8A6] font-semibold text-xs flex items-center justify-center shrink-0">
                        {issue.assignee.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs text-[#1E293B] max-w-[90px] truncate">
                        {issue.assignee.name}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-[#64748B] italic">
                      <User className="w-3 h-3" /> Unassigned
                    </span>
                  )}
                </td>

                {/* Updated Date */}
                <td className="py-3.5 px-2.5 hidden lg:table-cell text-xs text-[#64748B] whitespace-nowrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {new Date(issue.updatedAt).toLocaleDateString()}
                  </span>
                </td>

                {/* Action Link */}
                <td className="py-3.5 px-3 text-right whitespace-nowrap">
                  <Link
                    to={`/issues/${issue.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#14B8A6] group-hover:translate-x-0.5 transition-all"
                  >
                    <span>View</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
