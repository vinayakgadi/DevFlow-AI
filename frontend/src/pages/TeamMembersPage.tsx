import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Mail,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api';
import {
  OrganizationInvitation,
  getOrganizationInvitations,
  revokeInvitation,
} from '../services/invitation.service';
import { InviteMemberModal } from '../components/organization/InviteMemberModal';

export const TeamMembersPage: React.FC = () => {
  const { user, activeOrg } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & State
  const [searchMember, setSearchMember] = useState('');
  const [invitationStatusFilter, setInvitationStatusFilter] = useState<string>('ALL');
  const [showInviteModal, setShowInviteModal] = useState(false);

  const canManageInvitations =
    activeOrg?.role === 'PROJECT_MANAGER' ||
    activeOrg?.role === 'SUPER_ADMIN' ||
    user?.isSuperAdmin;

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      setError(null);

      // Fetch organization details (which includes members)
      const orgRes = await apiClient.get(`/organizations/${activeOrg.id}`);
      setMembers(orgRes.data.data.organization.members || []);

      // Fetch invitations
      if (canManageInvitations) {
        try {
          const invData = await getOrganizationInvitations(activeOrg.id);
          setInvitations(invData);
        } catch (invErr) {
          console.warn('Could not fetch invitations:', invErr);
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to load organization members');
    } finally {
      setLoading(false);
    }
  }, [activeOrg, canManageInvitations]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRevoke = async (invitationId: string, email: string) => {
    if (!activeOrg) return;
    if (!window.confirm(`Revoke pending invitation for ${email}?`)) return;

    try {
      await revokeInvitation(activeOrg.id, invitationId);
      setInvitations((prev) =>
        prev.map((inv) =>
          inv.id === invitationId
            ? { ...inv, status: 'REVOKED', revokedAt: new Date().toISOString() }
            : inv
        )
      );
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to revoke invitation');
    }
  };

  const filteredMembers = members.filter((m) => {
    if (!searchMember) return true;
    const q = searchMember.toLowerCase();
    return (
      m.user?.name?.toLowerCase().includes(q) ||
      m.user?.email?.toLowerCase().includes(q) ||
      m.role?.toLowerCase().includes(q)
    );
  });

  const filteredInvitations = invitations.filter((inv) => {
    if (invitationStatusFilter === 'ALL') return true;
    return inv.status === invitationStatusFilter;
  });

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-[#101C2C] text-white border-[#101C2C]';
      case 'PROJECT_MANAGER':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      case 'TEAM_LEAD':
        return 'bg-blue-50 text-[#2563EB] border-blue-200';
      default:
        return 'bg-slate-100 text-[#1E293B] border-[#E2E8F0]';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'ACCEPTED':
        return 'bg-green-50 text-[#16A34A] border-green-200';
      case 'REVOKED':
        return 'bg-red-50 text-[#DC2626] border-red-200';
      case 'EXPIRED':
      default:
        return 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">
            Organization Team & Members
          </h1>
          <p className="text-xs text-[#64748B]">
            Workspace: <span className="text-[#0D9488] font-medium">{activeOrg?.name}</span> • Manage developers, roles, and pending invitations.
          </p>
        </div>

        {canManageInvitations && (
          <button
            onClick={() => setShowInviteModal(true)}
            className="flex items-center gap-2 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
          >
            <UserPlus className="h-4 w-4" />
            <span>Invite Member</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: Active Organization Members */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#14B8A6]" />
            <h2 className="text-base font-semibold text-[#101C2C]">
              Active Members ({members.length})
            </h2>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={searchMember}
              onChange={(e) => setSearchMember(e.target.value)}
              placeholder="Search members..."
              className="h-8 pl-8 pr-3 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 w-52 md:w-64"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent" />
            <p className="text-xs text-[#64748B]">Loading members...</p>
          </div>
        ) : (
          <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] overflow-hidden shadow-xs">
            {filteredMembers.map((m) => {
              const isCurrentUser = m.userId === user?.id;

              return (
                <div
                  key={m.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="h-9 w-9 rounded-full bg-[#101C2C] flex items-center justify-center text-xs font-bold text-[#14B8A6]">
                      {m.user?.name?.charAt(0) || 'U'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#101C2C]">{m.user?.name}</span>
                        {isCurrentUser && (
                          <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B]">{m.user?.email}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${getRoleBadge(
                        m.role
                      )}`}
                    >
                      {m.role.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Joined {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: Organization Invitations */}
      {canManageInvitations && (
        <div className="space-y-4 pt-4 border-t border-[#E2E8F0]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#14B8A6]" />
              <h2 className="text-base font-semibold text-[#101C2C]">
                Invitations ({invitations.length})
              </h2>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1 text-xs bg-white border border-[#E2E8F0] rounded-lg p-1">
              {(['ALL', 'PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setInvitationStatusFilter(st)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    invitationStatusFilter === st
                      ? 'bg-[#14B8A6] text-white font-semibold'
                      : 'text-[#64748B] hover:text-[#101C2C]'
                  }`}
                >
                  {st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {filteredInvitations.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
              No invitations match the selected filter.
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] overflow-hidden shadow-xs">
              {filteredInvitations.map((inv) => {
                const isPending = inv.status === 'PENDING';

                return (
                  <div
                    key={inv.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B]">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#101C2C] font-mono">
                            {inv.email}
                          </span>
                          <span
                            className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded border ${getStatusBadge(
                              inv.status
                            )}`}
                          >
                            {inv.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#64748B] mt-0.5">
                          <span>Role: {inv.role.replace('_', ' ')}</span>
                          <span>•</span>
                          <span>Invited by: {inv.invitedBy?.name || 'Admin'}</span>
                          <span>•</span>
                          <span>Expires: {new Date(inv.expiresAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isPending && (
                        <button
                          onClick={() => handleRevoke(inv.id, inv.email)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#DC2626] hover:bg-red-50 rounded transition-colors"
                          title="Revoke invitation"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                      {inv.status === 'ACCEPTED' && (
                        <span className="text-[11px] text-[#16A34A] flex items-center gap-1 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            Accepted{' '}
                            {inv.acceptedAt ? new Date(inv.acceptedAt).toLocaleDateString() : ''}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Invite Member Modal */}
      {showInviteModal && activeOrg && (
        <InviteMemberModal
          organizationId={activeOrg.id}
          organizationName={activeOrg.name}
          onClose={() => setShowInviteModal(false)}
          onInvitationCreated={(result) => {
            setInvitations((prev) => [result.invitation, ...prev]);
          }}
        />
      )}
    </div>
  );
};
