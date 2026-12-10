import React, { useState } from 'react';
import {
  X,
  UserPlus,
  Mail,
  Shield,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  createInvitation,
  CreateInvitationResult,
} from '../../services/invitation.service';

interface InviteMemberModalProps {
  organizationId: string;
  organizationName: string;
  onClose: () => void;
  onInvitationCreated: (result: CreateInvitationResult) => void;
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  organizationId,
  organizationName,
  onClose,
  onInvitationCreated,
}) => {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'PROJECT_MANAGER' | 'TEAM_LEAD' | 'DEVELOPER'>('DEVELOPER');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<CreateInvitationResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    try {
      setLoading(true);
      setError(null);
      const result = await createInvitation(organizationId, {
        email: email.trim().toLowerCase(),
        role,
      });

      setCreatedResult(result);
      onInvitationCreated(result);
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Failed to send invitation. Please check your permissions or network connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!createdResult?.inviteLink) return;
    navigator.clipboard.writeText(createdResult.inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C2C]/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488] border border-teal-200">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#101C2C]">Invite Team Member</h2>
              <p className="text-[11px] text-[#64748B]">
                To <span className="text-[#1E293B] font-medium">{organizationName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#101C2C] rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {createdResult ? (
          /* Success Screen with Copy Link */
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16A34A]">
                <Check className="h-4 w-4" />
                <span>Invitation Successfully Created</span>
              </div>
              <p className="text-xs text-[#1E293B] leading-relaxed">
                An invitation was generated for{' '}
                <strong className="text-[#101C2C] font-mono">{createdResult.invitation.email}</strong> as{' '}
                <span className="font-semibold text-[#16A34A]">
                  {createdResult.invitation.role}
                </span>
                .
              </p>
              <p className="text-[11px] text-[#64748B]">
                {createdResult.emailResult.message}
              </p>
            </div>

            {/* Inspect / Copy Invite Link Box */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#1E293B]">
                Invitation Link (Valid for 7 Days)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdResult.inviteLink}
                  className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#1E293B] font-mono select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[10px] text-[#64748B]">
                Share this secure single-use link with the developer so they can accept and join.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setEmail('');
                }}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#101C2C] hover:bg-[#F8FAFC]"
              >
                Invite Another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Invitation Form */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Developer's Email Address <span className="text-[#DC2626]">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex.developer@company.com"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3.5 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                Organization Role <span className="text-[#DC2626]">*</span>
              </label>
              <div className="relative">
                <Shield className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as any)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3.5 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                >
                  <option value="DEVELOPER">Developer (View & manage assigned project tasks)</option>
                  <option value="TEAM_LEAD">Team Lead (Lead squads, review and assign tasks)</option>
                  <option value="PROJECT_MANAGER">
                    Project Manager (Full management of projects and sprints)
                  </option>
                </select>
              </div>
              <p className="text-[10px] text-[#64748B] mt-1">
                Public invitations cannot assign platform Super Admin privileges.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B] space-y-1">
              <span className="font-semibold text-[#101C2C]">Invitation Details:</span>
              <ul className="list-disc list-inside space-y-0.5 text-[#64748B] text-[10px]">
                <li>Cryptographically secure single-use token generated</li>
                <li>Valid for 7 days before expiring automatically</li>
                <li>Invitee must authenticate with matching email to accept</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50 transition-colors shadow-xs"
              >
                {loading ? 'Generating Invitation...' : 'Send Invitation'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
