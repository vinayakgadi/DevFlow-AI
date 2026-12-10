import React from 'react';
import { Link } from 'react-router-dom';
import { Sliders, Database, Key, Bell } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">System Settings</h1>
        <p className="text-xs text-[#64748B]">
          Environment configuration, connectivity endpoints, and integration credentials.
        </p>
      </div>

      <div className="space-y-4">
        {/* Environment Configuration */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-[#E2E8F0]">
            <Sliders className="h-5 w-5 text-[#14B8A6]" />
            <h3 className="text-sm font-semibold text-[#101C2C]">Frontend API Endpoint</h3>
          </div>
          <div className="mt-4 space-y-2 text-xs">
            <label className="block text-[#64748B] font-medium">VITE_API_BASE_URL</label>
            <input
              type="text"
              readOnly
              value={import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#1E293B] font-mono text-xs focus:outline-none"
            />
            <p className="text-[11px] text-[#64748B]">
              Loaded dynamically from <code className="text-[#101C2C] font-medium">frontend/.env</code>.
            </p>
          </div>
        </div>

        {/* Database Configuration */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-[#E2E8F0]">
            <Database className="h-5 w-5 text-[#14B8A6]" />
            <h3 className="text-sm font-semibold text-[#101C2C]">PostgreSQL Database Service</h3>
          </div>
          <div className="mt-3 space-y-2 text-xs text-[#64748B]">
            <p>
              Database: <code className="text-[#101C2C] font-medium">devflow_db</code>
            </p>
            <p>
              Port: <code className="text-[#101C2C] font-medium">5432</code>
            </p>
            <p>
              Driver / ORM:{' '}
              <code className="text-[#101C2C] font-medium">
                Prisma Client v6.x (PostgreSQL adapter)
              </code>
            </p>
          </div>
        </div>

        {/* Notification Preferences Shortcut */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-[#14B8A6]" />
            <div>
              <h3 className="text-sm font-semibold text-[#101C2C]">Notification Preferences</h3>
              <p className="text-xs text-[#64748B]">
                Configure per-event in-app alerts for tasks, bugs, sprints, mentions, and GitHub PR links.
              </p>
            </div>
          </div>
          <Link
            to="/notifications?tab=preferences"
            className="inline-flex items-center justify-center rounded-lg bg-[#101C2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#182940] shrink-0"
          >
            Manage Preferences
          </Link>
        </div>

        {/* Future Integrations Roadmap */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-[#E2E8F0]">
            <Key className="h-5 w-5 text-[#F59E0B]" />
            <h3 className="text-sm font-semibold text-[#101C2C]">
              Platform Modules & Integrations
            </h3>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="font-semibold text-[#101C2C]">Google Gemini API</span>
              <p className="text-[11px] text-[#64748B] mt-1">Smart PR review & task generation</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="font-semibold text-[#101C2C]">GitHub Webhooks</span>
              <p className="text-[11px] text-[#64748B] mt-1">Repository synchronization</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="font-semibold text-[#101C2C]">JWT Authentication</span>
              <p className="text-[11px] text-[#64748B] mt-1">Role-Based Access Control</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
