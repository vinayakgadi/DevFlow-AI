import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createOrganizationApi } from '../services/auth.service';
import {
  Building2,
  Sparkles,
  ArrowRight,
  AlertCircle,
  FileText,
  Crown,
} from 'lucide-react';

export const OnboardingPage: React.FC = () => {
  const { user, refreshOrganizations } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please provide an organization name');
      return;
    }

    setLoading(true);
    try {
      await createOrganizationApi({
        name: name.trim(),
        description: description.trim() || undefined,
      });

      await refreshOrganizations();
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0D9488] border border-teal-200 mb-3">
            <Sparkles className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Workspace Setup</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101C2C] sm:text-3xl">
            Welcome to DevFlow, {user?.name.split(' ')[0]}!
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Set up your primary engineering organization to collaborate on projects, sprints, and AI workflows.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-sm">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Organization / Team Name
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#64748B]">
                  <Building2 className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Stripe Engineering, HyperScale Labs"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Description <span className="text-[#64748B] font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute top-2.5 left-0 flex items-center pl-3 text-[#64748B]">
                  <FileText className="h-4 w-4" />
                </div>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell your squad what this organization builds..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#64748B]">
              <div className="flex items-center gap-2 font-semibold text-[#101C2C] mb-1">
                <Crown className="h-4 w-4 text-[#F59E0B]" />
                <span>Assigned Role: Project Manager (Owner)</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                As the organization creator, you will have administrative authority to add team members, assign developer roles, manage sprints, and configure repositories.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] py-2.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
            >
              <span>{loading ? 'Creating Organization...' : 'Launch Organization Workspace'}</span>
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
