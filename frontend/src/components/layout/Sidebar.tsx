import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderGit2,
  CheckSquare,
  Users,
  Bot,
  GitBranch,
  Settings,
  User as UserIcon,
  Layers,
  Bug,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen = false,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { activeOrg } = useAuth();

  const navItems: Array<{
    name: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Projects', path: '/projects', icon: FolderGit2 },
    { name: 'Tasks & Sprints', path: '/tasks', icon: CheckSquare },
    { name: 'Bug Tracker', path: '/issues', icon: Bug },
    { name: 'Team & Members', path: '/team', icon: Users },
    { name: 'AI Assistant', path: '/ai-assistant', icon: Bot },
    { name: 'Analytics', path: '/analytics', icon: BarChart3 },
    { name: 'Notifications', path: '/notifications', icon: Bell },
    { name: 'GitHub Integration', path: '/github', icon: GitBranch },
    { name: 'User Profile', path: '/profile', icon: UserIcon },
    { name: 'System Settings', path: '/settings', icon: Settings },
  ];

  const renderNavContent = (isCompact: boolean) => (
    <>
      <div className="mb-3 flex items-center justify-between px-3 py-2">
        {!isCompact && (
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Platform Navigation
          </span>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex items-center justify-center rounded-md p-1 text-slate-400 hover:bg-[#182940] hover:text-white transition-colors ml-auto"
            title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCompact ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto sidebar-scroll pr-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.path === '/'}
              onClick={onCloseMobile}
              title={isCompact ? item.name : undefined}
              className={({ isActive }) =>
                `relative flex items-center ${
                  isCompact ? 'justify-center px-2.5' : 'justify-between px-3'
                } rounded-lg py-2.5 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#182940] text-white shadow-xs before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-1 before:rounded-r before:bg-[#14B8A6]'
                    : 'text-slate-300 hover:bg-[#182940]/70 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#14B8A6]' : 'text-slate-400'
                      }`}
                    />
                    {!isCompact && <span className="truncate">{item.name}</span>}
                  </div>
                  {!isCompact && item.badge && (
                    <span className="rounded bg-[#182940] px-1.5 py-0.5 text-[9px] font-medium text-slate-300 border border-[#243B55] shrink-0">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Organization Context Card */}
      {!isCompact ? (
        <div className="mt-4 rounded-xl border border-[#1E324B] bg-[#182940]/80 p-3 text-xs text-slate-300">
          <div className="flex items-center justify-between text-white font-medium mb-1">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="h-4 w-4 text-[#14B8A6] shrink-0" />
              <span className="truncate">{activeOrg?.name || 'Default Context'}</span>
            </div>
            {activeOrg?.role && (
              <span className="text-[9px] font-semibold text-[#14B8A6] uppercase ml-2 shrink-0">
                {activeOrg.role.replace('_', ' ')}
              </span>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Multi-tenant RBAC & Engineering Workspace active.
          </p>
        </div>
      ) : (
        <div
          className="mt-4 flex justify-center rounded-xl border border-[#1E324B] bg-[#182940]/80 p-2.5"
          title={activeOrg?.name || 'Default Context'}
        >
          <Layers className="h-4 w-4 text-[#14B8A6]" />
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex ${
          collapsed ? 'w-20' : 'w-64'
        } shrink-0 flex-col border-r border-[#1E324B] bg-[#101C2C] p-3.5 text-white transition-all duration-200`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101C2C]/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#101C2C] border-r border-[#1E324B] p-4 text-white shadow-2xl">
            <div className="mb-2 flex items-center justify-between border-b border-[#1E324B] pb-3">
              <span className="text-sm font-bold text-white">
                DevFlow <span className="text-[#14B8A6]">AI</span>
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#182940] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
