import React from 'react';
import { Search, X } from 'lucide-react';
import {
  IssueQueryParams,
  IssueStatus,
  IssueSeverity,
  IssuePriority,
} from '../../services/issue.service';
import { Project } from '../../services/project.service';

interface Props {
  filters: IssueQueryParams;
  projects: Project[];
  onFilterChange: (newFilters: IssueQueryParams) => void;
  onClearFilters: () => void;
}

export const IssueFilters: React.FC<Props> = ({
  filters,
  projects,
  onFilterChange,
  onClearFilters,
}) => {
  const hasActiveFilters = Boolean(
    filters.search ||
      filters.projectId ||
      filters.status ||
      filters.severity ||
      filters.priority
  );

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-4 shadow-xs">
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search bugs by key (CORE-BUG-1) or keywords..."
            value={filters.search || ''}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value, page: 1 })}
            className="w-full pl-9 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          />
        </div>

        {/* Project Filter */}
        <div className="min-w-[180px]">
          <select
            value={filters.projectId || ''}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                projectId: e.target.value || undefined,
                page: 1,
              })
            }
            className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.key}] {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter */}
        <div className="min-w-[150px]">
          <select
            value={filters.status || ''}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                status: (e.target.value as IssueStatus) || undefined,
                page: 1,
              })
            }
            className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </div>

        {/* Severity Filter */}
        <div className="min-w-[150px]">
          <select
            value={filters.severity || ''}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                severity: (e.target.value as IssueSeverity) || undefined,
                page: 1,
              })
            }
            className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">Critical Impact</option>
            <option value="HIGH">High Impact</option>
            <option value="MEDIUM">Medium Impact</option>
            <option value="LOW">Low Impact</option>
          </select>
        </div>

        {/* Priority Filter */}
        <div className="min-w-[150px]">
          <select
            value={filters.priority || ''}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                priority: (e.target.value as IssuePriority) || undefined,
                page: 1,
              })
            }
            className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent Fix</option>
            <option value="HIGH">High Priority</option>
            <option value="MEDIUM">Medium Priority</option>
            <option value="LOW">Low Priority</option>
          </select>
        </div>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <button
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F8FAFC] text-[#1E293B] rounded-lg text-xs font-medium border border-[#E2E8F0] transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
};
