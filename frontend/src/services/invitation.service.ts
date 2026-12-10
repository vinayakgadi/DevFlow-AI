import { apiClient } from './api';

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
export type OrgRole = 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'TEAM_LEAD' | 'DEVELOPER';

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: OrgRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
  invitedBy?: {
    id: string;
    name: string;
    email: string;
  };
  acceptedBy?: {
    id: string;
    name: string;
    email: string;
  };
  organization?: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
  };
}

export interface CreateInvitationResult {
  invitation: OrganizationInvitation;
  rawToken: string;
  inviteLink: string;
  emailResult: {
    sent: boolean;
    provider: string;
    previewLink?: string;
    message: string;
  };
}

export async function getOrganizationInvitations(
  organizationId: string
): Promise<OrganizationInvitation[]> {
  const response = await apiClient.get<{
    success: boolean;
    data: { invitations: OrganizationInvitation[] };
  }>(`/organizations/${organizationId}/invitations`);
  return response.data.data.invitations;
}

export async function createInvitation(
  organizationId: string,
  data: { email: string; role: 'PROJECT_MANAGER' | 'TEAM_LEAD' | 'DEVELOPER' }
): Promise<CreateInvitationResult> {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    data: CreateInvitationResult;
  }>(`/organizations/${organizationId}/invitations`, data);
  return response.data.data;
}

export async function revokeInvitation(
  organizationId: string,
  invitationId: string
): Promise<void> {
  await apiClient.delete(`/organizations/${organizationId}/invitations/${invitationId}`);
}

export async function getInvitationByToken(
  token: string
): Promise<OrganizationInvitation> {
  const response = await apiClient.get<{
    success: boolean;
    data: { invitation: OrganizationInvitation };
  }>(`/invitations/${token}`);
  return response.data.data.invitation;
}

export async function acceptInvitation(
  token: string
): Promise<{
  organization: { id: string; name: string; slug: string };
  member: any;
}> {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    data: {
      organization: { id: string; name: string; slug: string };
      member: any;
    };
  }>(`/invitations/${token}/accept`);
  return response.data.data;
}
