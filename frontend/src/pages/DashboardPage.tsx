import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderGit2,
  CheckSquare,
  Layers,
  Users,
  ArrowRight,
  Sparkles,
  Bug,
  BarChart3,
  Bot,
} from 'lucide-react';
import { ApiHealthStatus } from '../components/health/ApiHealthStatus';
import { useAuth } from '../context/AuthContext';
import { getProjects, Project } from '../services/project.service';
import { getTasks, Task } from '../services/task.service';
import { issueService, IssueAnalytics } from '../services/issue.service';

export const DashboardPage: React.FC = () => {
  const { user, activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [issueAnalytics, setIssueAnalytics] = useState<IssueAnalytics | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadDashboardData() {
      if (!activeOrg) return;
      try {
        const [projData, taskData, analyticsData] = await Promise.all([
          getProjects(activeOrg.id),
          getTasks({ organizationId: activeOrg.id }),
          issueService.getAnalytics({ organizationId: activeOrg.id }).catch(() => null),
        ]);
        if (isMounted) {
          setProjects(projData);
          setTasks(taskData);
          setIssueAnalytics(analyticsData);
        }
      } catch (err) {
        console.error('Failed to load dashboard metrics', err);
      }
    }

    loadDashboardData();
    return () => {
      isMounted = false;
    };
  }, [activeOrg]);

  const activeProjectsCount = projects.filter((p) => p.status === 'ACTIVE').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'IN_PROGRESS');
  const doneTasks = tasks.filter((t) => t.status === 'DONE');

  const quickStats = [
    {
      title: 'Total Projects',
      value: String(projects.length),
      change: `${activeProjectsCount} active projects`,
      icon: FolderGit2,
      iconClasses: 'bg-teal-50 text-[#0D9488] border border-teal-200',
      highlight: true,
    },
    {
      title: 'In Progress Tasks',
      value: String(inProgressTasks.length),
      change: `${tasks.length} total tasks across org`,
      icon: CheckSquare,
      iconClasses: 'bg-blue-50 text-[#2563EB] border border-blue-200',
      highlight: false,
    },
    {
      title: 'Completed Tasks',
      value: String(doneTasks.length),
      change: `${Math.round((doneTasks.length / (tasks.length || 1)) * 100)}% completion rate`,
      icon: Layers,
      iconClasses: 'bg-green-50 text-[#16A34A] border border-green-200',
      highlight: false,
    },
    {
      title: 'Organization Members',
      value: String(activeOrg?.memberCount || 1),
      change: `Role: ${(activeOrg?.role || 'Member').replace('_', ' ')}`,
      icon: Users,
      iconClasses: 'bg-slate-100 text-[#101C2C] border border-[#E2E8F0]',
      highlight: false,
    },
  ];

  // Task workflow distribution for clean bar visualization
  const taskDistribution = [
    {
      label: 'Backlog',
      count: tasks.filter((t) => t.status === 'BACKLOG').length,
      barColor: 'bg-[#64748B]',
      badgeColor: 'text-[#64748B]',
    },
    {
      label: 'To Do',
      count: tasks.filter((t) => t.status === 'TODO').length,
      barColor: 'bg-[#2563EB]',
      badgeColor: 'text-[#2563EB]',
    },
    {
      label: 'In Progress',
      count: inProgressTasks.length,
      barColor: 'bg-[#14B8A6]',
      badgeColor: 'text-[#0D9488]',
    },
    {
      label: 'In Review',
      count: tasks.filter((t) => t.status === 'IN_REVIEW').length,
      barColor: 'bg-[#F59E0B]',
      badgeColor: 'text-amber-700',
    },
    {
      label: 'Done',
      count: doneTasks.length,
      barColor: 'bg-[#16A34A]',
      badgeColor: 'text-[#16A34A]',
    },
  ];

  const maxTaskCount = Math.max(...taskDistribution.map((d) => d.count), 1);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0D9488] border border-teal-200 mb-4">
            <Sparkles className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Workspace: {activeOrg?.name || 'DevFlow AI'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101C2C] sm:text-3xl">
            Welcome back, <span className="text-[#0D9488]">{user?.name || 'Engineer'}</span>
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
            Manage projects, collaborate on Kanban boards, plan agile sprints, and track defects across your engineering organization.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
            >
              <span>Go to Projects</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-4 py-2 text-xs font-medium text-[#1E293B] transition-colors"
            >
              <span>View All Tasks</span>
            </Link>
            <Link
              to="/issues"
              className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-4 py-2 text-xs font-medium text-[#1E293B] transition-colors"
            >
              <Bug className="h-3.5 w-3.5 text-[#DC2626]" />
              <span>Bug Tracker</span>
            </Link>
            <Link
              to="/ai-assistant"
              className="inline-flex items-center gap-2 rounded-lg border border-[#101C2C] bg-[#101C2C] hover:bg-[#182940] px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Bot className="h-3.5 w-3.5 text-[#14B8A6]" />
              <span>AI Assistant</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.title}
              className={`rounded-xl border bg-white p-5 shadow-xs transition-colors ${
                stat.highlight
                  ? 'border-[#14B8A6]/40 ring-1 ring-[#14B8A6]/10'
                  : 'border-[#E2E8F0] hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{stat.title}</span>
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.iconClasses}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3">
                <p
                  className={`text-2xl font-bold tracking-tight ${
                    stat.highlight ? 'text-[#0D9488]' : 'text-[#101C2C]'
                  }`}
                >
                  {stat.value}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">{stat.change}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Engineering Analytics & Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Task Workflow Distribution Chart */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#14B8A6]" />
              <h2 className="text-sm font-semibold text-[#101C2C]">Task Workflow Distribution</h2>
            </div>
            <span className="text-xs font-mono text-[#64748B]">{tasks.length} total</span>
          </div>

          <div className="space-y-3">
            {taskDistribution.map((item) => {
              const widthPct = tasks.length > 0 ? Math.round((item.count / maxTaskCount) * 100) : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1E293B]">{item.label}</span>
                    <span className={`font-mono font-semibold ${item.badgeColor}`}>
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.barColor} transition-all duration-300`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Defect Health Summary Card */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Bug className="h-4 w-4 text-[#14B8A6]" />
              <h2 className="text-sm font-semibold text-[#101C2C]">Quality & Defect Health</h2>
            </div>
            <Link
              to="/issues"
              className="text-xs font-medium text-[#0D9488] hover:text-[#14B8A6] flex items-center gap-1"
            >
              <span>Open Tracker</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {issueAnalytics ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">Open</span>
                <p className="text-xl font-bold text-[#2563EB] mt-1">{issueAnalytics.open}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">In Progress</span>
                <p className="text-xl font-bold text-[#0D9488] mt-1">{issueAnalytics.inProgress}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">In Review</span>
                <p className="text-xl font-bold text-[#F59E0B] mt-1">{issueAnalytics.inReview}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">Resolved</span>
                <p className="text-xl font-bold text-[#16A34A] mt-1">{issueAnalytics.resolved}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">Critical Bugs</span>
                <p className="text-xl font-bold text-[#DC2626] mt-1">{issueAnalytics.critical}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] font-medium text-[#64748B]">Closed</span>
                <p className="text-xl font-bold text-[#64748B] mt-1">{issueAnalytics.closed}</p>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#64748B]">
              No defect analytics available for the selected organization yet.
            </div>
          )}
        </div>
      </div>

      {/* Active Projects Quick Access */}
      {projects.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#101C2C] tracking-tight">
              Active Projects
            </h2>
            <Link
              to="/projects"
              className="text-xs text-[#0D9488] hover:text-[#14B8A6] font-medium flex items-center gap-1"
            >
              <span>View all projects</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {projects.slice(0, 3).map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 hover:border-[#14B8A6]/50 shadow-xs transition-all space-y-2.5 group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#0D9488] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                    {p.key}
                  </span>
                  <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]">
                    {p.status}
                  </span>
                </div>
                <h3 className="font-semibold text-[#101C2C] text-sm group-hover:text-[#0D9488] transition-colors">
                  {p.name}
                </h3>
                <p className="text-xs text-[#64748B] line-clamp-2">
                  {p.description || 'No description provided.'}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* System Infrastructure & Health Status */}
      <section id="health-section">
        <ApiHealthStatus />
      </section>
    </div>
  );
};
