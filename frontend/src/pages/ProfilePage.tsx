import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { updateProfileApi, changePasswordApi } from '../services/auth.service';
import {
  User as UserIcon,
  Mail,
  Lock,
  Building2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  KeyRound,
  ShieldAlert,
  Calendar,
  Sparkles,
} from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();

  // Profile Edit State
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);

    try {
      await updateProfileApi({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
      });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Profile details saved successfully.' });
    } catch (err: any) {
      setProfileMsg({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordMsg({
        type: 'error',
        text: 'New password must contain uppercase, lowercase, and numeric characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changePasswordApi(currentPassword, newPassword);
      setPasswordMsg({ type: 'success', text: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordMsg({ type: 'error', text: err.message || 'Failed to change password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-[#101C2C] text-white border-[#101C2C]';
      case 'PROJECT_MANAGER':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      case 'TEAM_LEAD':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-blue-50 text-[#2563EB] border-blue-200';
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header Profile Summary */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-[#101C2C] flex items-center justify-center text-xl font-bold text-[#14B8A6] shadow-xs">
              {user?.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase() || 'U'}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-[#101C2C] tracking-tight">{user?.name}</h1>
                {user?.isSuperAdmin && (
                  <span className="flex items-center gap-1 rounded-full bg-[#101C2C] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    <ShieldAlert className="h-3 w-3 text-[#14B8A6]" />
                    Platform Super Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                <span>{user?.email}</span>
              </p>
              <p className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-1">
                <Calendar className="h-3 w-3 text-slate-400" />
                <span>
                  Member since{' '}
                  {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Active Account'}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <span className="block text-[10px] uppercase font-semibold text-[#64748B] tracking-wider">
              Active Memberships
            </span>
            <span className="text-lg font-bold text-[#101C2C]">
              {user?.memberships?.length || 0} Organizations
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile Information Card */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
            <UserIcon className="h-4 w-4 text-[#14B8A6]" />
            <h2 className="text-sm font-semibold text-[#101C2C]">Personal Information</h2>
          </div>

          {profileMsg && (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                profileMsg.type === 'success'
                  ? 'border-green-200 bg-green-50 text-[#16A34A]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              {profileMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B] cursor-not-allowed"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Email addresses cannot be modified directly.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Avatar Image URL
              </label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
            <KeyRound className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="text-sm font-semibold text-[#101C2C]">Security & Password</h2>
          </div>

          {passwordMsg && (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                passwordMsg.type === 'success'
                  ? 'border-green-200 bg-green-50 text-[#16A34A]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              {passwordMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
              )}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Min 8 characters with upper, lower, & numbers
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="flex items-center gap-2 rounded-lg bg-[#101C2C] hover:bg-[#182940] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5 text-[#14B8A6]" />
              <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Organization Memberships & Assigned Roles */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[#14B8A6]" />
            <h2 className="text-sm font-semibold text-[#101C2C]">
              Organization Memberships & Roles
            </h2>
          </div>
          <span className="text-xs text-[#64748B]">Role-Based Access Control</span>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {user?.memberships && user.memberships.length > 0 ? (
            user.memberships.map((m) => (
              <div
                key={m.organizationId}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488] border border-teal-200">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#101C2C] text-xs">{m.organizationName}</h3>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        @{m.organizationSlug}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${getRoleBadge(
                      m.role
                    )}`}
                  >
                    {m.role}
                  </span>
                </div>

                {m.organizationDescription && (
                  <p className="mt-3 text-[11px] text-[#64748B] line-clamp-2">
                    {m.organizationDescription}
                  </p>
                )}

                <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-[10px] text-[#64748B]">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3 text-[#16A34A]" />
                    Access Verified
                  </span>
                  <span>{m.role.replace('_', ' ')}</span>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full py-8 text-center text-xs text-[#64748B]">
              No organization memberships found. Go to onboarding to establish your first organization.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
