import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderGit2,
  Plus,
  Search,
  Filter,
  Users,
  CheckCircle2,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { Project, getProjects } from '../services/project.service';
import { useAuth } from '../context/AuthContext';
import { CreateProjectModal } from '../components/projects/CreateProjectModal';

export const ProjectsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const data = await getProjects(activeOrg.id);
      setProjects(data);
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoading(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const filteredProjects = projects.filter((p) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = p.name.toLowerCase().includes(q);
      const matchKey = p.key.toLowerCase().includes(q);
      if (!matchName && !matchKey) return false;
    }
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    return true;
  });

  const getProjectStatusBadge = (status: Project['status']) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      case 'COMPLETED':
        return 'bg-green-50 text-[#16A34A] border-green-200';
      case 'ON_HOLD':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'PLANNING':
        return 'bg-blue-50 text-[#2563EB] border-blue-200';
      case 'ARCHIVED':
      default:
        return 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">Projects Workspace</h1>
          <p className="text-xs text-[#64748B]">
            Active workspace: <span className="text-[#0D9488] font-medium">{activeOrg?.name}</span> • Manage repositories, project scopes, and engineering sprints.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
        >
          <Plus className="h-4 w-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name or key..."
            className="h-8 pl-8 pr-3 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 w-64 md:w-80"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[#64748B]" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="PLANNING">Planning</option>
            <option value="ACTIVE">Active</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="COMPLETED">Completed</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent" />
          <p className="text-xs text-[#64748B]">Loading projects...</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488] border border-teal-200">
            <FolderGit2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#101C2C]">No projects found</h3>
            <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
              Get started by creating your team's first project to organize tasks, Kanban boards, and sprints.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create First Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((p) => {
            const taskCount = p._count?.tasks ?? 0;
            const sprintCount = p._count?.sprints ?? 0;
            const memberCount = p._count?.members ?? 0;

            return (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="group rounded-xl border border-[#E2E8F0] bg-white p-5 hover:border-[#14B8A6]/60 shadow-xs transition-all flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#101C2C] text-[#14B8A6] transition-transform group-hover:scale-105">
                        <FolderGit2 className="h-5 w-5" />
                      </div>
                      <div>
                        <span className="font-mono text-[10px] font-semibold text-[#0D9488]">
                          {p.key}
                        </span>
                        <h3 className="font-semibold text-[#101C2C] text-sm group-hover:text-[#0D9488] transition-colors">
                          {p.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`text-[9px] font-semibold uppercase px-2 py-0.5 rounded border ${getProjectStatusBadge(
                        p.status
                      )}`}
                    >
                      {p.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                    {p.description || 'No description provided.'}
                  </p>

                  {p.targetDate && (
                    <div className="text-[11px] text-[#64748B]">
                      Target Due:{' '}
                      <span className="font-medium text-[#101C2C]">
                        {new Date(p.targetDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-4 mt-4 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                      {taskCount} tasks
                    </span>
                    <span className="flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-slate-400" />
                      {sprintCount} sprints
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {memberCount}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 font-medium text-[#0D9488] group-hover:translate-x-0.5 transition-transform">
                    <span>Open</span>
                    <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreateModal && activeOrg && (
        <CreateProjectModal
          organizationId={activeOrg.id}
          onClose={() => setShowCreateModal(false)}
          onProjectCreated={(newProj) => {
            setProjects((prev) => [newProj, ...prev]);
            setShowCreateModal(false);
          }}
        />
      )}
    </div>
  );
};
