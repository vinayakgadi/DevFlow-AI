import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Building,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LogIn,
  UserPlus,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  OrganizationInvitation,
  getInvitationByToken,
  acceptInvitation,
} from '../services/invitation.service';

export const AcceptInvitationPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, logout, refreshOrganizations, setActiveOrg } = useAuth();

  const [invitation, setInvitation] = useState<OrganizationInvitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedOrg, setAcceptedOrg] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function fetchInvite() {
      if (!token) return;
      try {
        setLoading(true);
        setError(null);
        const data = await getInvitationByToken(token);
        if (isMounted) setInvitation(data);
      } catch (err: any) {
        if (isMounted) {
          setError(
            err?.response?.data?.error?.message ||
              err?.message ||
              'This invitation link is invalid, expired, or has been revoked.'
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchInvite();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    try {
      setAccepting(true);
      setError(null);
      const result = await acceptInvitation(token);
      setAcceptedOrg(result.organization);
      await refreshOrganizations();
      setActiveOrg(result.organization as any);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to accept invitation');
    } finally {
      setAccepting(false);
    }
  };

  const handleSwitchAccount = async () => {
    await logout();
    if (invitation) {
      navigate(
        `/login?redirect=/invite/${token}&email=${encodeURIComponent(invitation.email)}`
      );
    } else {
      navigate('/login');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] p-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent mb-3" />
        <p className="text-xs text-[#64748B]">Verifying invitation token...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white shadow-sm p-8 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#101C2C] text-[#14B8A6] shadow-xs">
            <Building className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[#101C2C] tracking-tight">
            Organization Invitation
          </h1>
          <p className="text-xs text-[#64748B]">DevFlow AI Engineering Workspace</p>
        </div>

        {error ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center space-y-2">
              <AlertCircle className="h-6 w-6 text-[#DC2626] mx-auto" />
              <h3 className="text-sm font-semibold text-[#101C2C]">Invitation Unavailable</h3>
              <p className="text-xs text-[#DC2626] leading-relaxed">{error}</p>
            </div>
            <div className="text-center">
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
              >
                <span>Return to DevFlow AI</span>
              </Link>
            </div>
          </div>
        ) : acceptedOrg ? (
          /* Acceptance Success */
          <div className="space-y-4 text-center">
            <div className="rounded-xl border border-green-200 bg-green-50 p-6 space-y-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#16A34A] border border-green-200">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-bold text-[#101C2C]">
                Welcome to {acceptedOrg.name}!
              </h2>
              <p className="text-xs text-[#64748B]">
                You have successfully joined the organization. You can now collaborate on projects, tasks, and sprints.
              </p>
            </div>

            <Link
              to="/projects"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
            >
              <span>Go to Projects Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : invitation ? (
          /* Invitation Details & Acceptance Action */
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs text-[#64748B]">Organization</span>
                <span className="text-sm font-bold text-[#101C2C]">
                  {invitation.organization?.name}
                </span>
              </div>

              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs text-[#64748B]">Assigned Role</span>
                <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
                  {invitation.role.replace('_', ' ')}
                </span>
              </div>

              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs text-[#64748B]">Issued To</span>
                <span className="text-xs font-mono font-medium text-[#1E293B]">
                  {invitation.email}
                </span>
              </div>

              {invitation.invitedBy && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#64748B]">Invited By</span>
                  <span className="text-xs text-[#1E293B] font-medium">
                    {invitation.invitedBy.name}
                  </span>
                </div>
              )}
            </div>

            {/* Authentication state check */}
            {!user ? (
              /* Case 1: Unauthenticated */
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-[#0D9488] text-xs text-center">
                  Please sign in or register with{' '}
                  <strong className="text-[#101C2C] font-mono">{invitation.email}</strong> to accept this invitation.
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to={`/login?redirect=/invite/${token}&email=${encodeURIComponent(invitation.email)}`}
                    className="flex items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign In</span>
                  </Link>

                  <Link
                    to={`/register?redirect=/invite/${token}&email=${encodeURIComponent(invitation.email)}`}
                    className="flex items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Create Account</span>
                  </Link>
                </div>
              </div>
            ) : user.email.toLowerCase() !== invitation.email.toLowerCase() ? (
              /* Case 2: Signed in as different user */
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-[#F59E0B]" />
                    <span>Account Mismatch</span>
                  </div>
                  <p className="leading-relaxed">
                    You are currently signed in as <strong className="text-[#101C2C]">{user.email}</strong>, but this invitation was sent to <strong className="text-[#101C2C]">{invitation.email}</strong>.
                  </p>
                </div>

                <button
                  onClick={handleSwitchAccount}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-2.5 text-xs font-medium text-[#1E293B] transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#64748B]" />
                  <span>Switch Account / Sign in as {invitation.email}</span>
                </button>
              </div>
            ) : (
              /* Case 3: Matching authenticated user */
              <div className="space-y-3">
                <button
                  onClick={handleAccept}
                  disabled={accepting}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 px-4 py-3 text-xs font-semibold text-white transition-colors shadow-xs"
                >
                  {accepting ? (
                    <span>Joining Organization...</span>
                  ) : (
                    <>
                      <span>Accept Invitation & Join Organization</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                <p className="text-center text-[10px] text-[#64748B]">
                  Signed in as <span className="text-[#1E293B] font-mono">{user.email}</span>
                </p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
