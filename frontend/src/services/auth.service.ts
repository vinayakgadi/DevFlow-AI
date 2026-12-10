import { apiClient, setAccessToken } from './api';

export type OrgRole = 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'TEAM_LEAD' | 'DEVELOPER';

export interface OrgMembership {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  organizationDescription?: string | null;
  role: OrgRole;
  joinedAt?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  avatarUrl?: string | null;
  createdAt: string;
  memberships: OrgMembership[];
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  role?: OrgRole;
  memberCount?: number;
  projectCount?: number;
}

export async function registerApi(input: {
  name: string;
  email: string;
  password: string;
  organizationName?: string;
}) {
  const response = await apiClient.post<{
    success: boolean;
    data: { user: User; accessToken: string; organization?: Organization };
  }>('/auth/register', input);

  setAccessToken(response.data.data.accessToken);
  return response.data.data;
}

export async function loginApi(input: { email: string; password: string }) {
  const response = await apiClient.post<{
    success: boolean;
    data: { user: User; accessToken: string };
  }>('/auth/login', input);

  setAccessToken(response.data.data.accessToken);
  return response.data.data;
}

let inflightRefreshPromise: Promise<{ user: User; accessToken: string }> | null = null;

export async function refreshApi() {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = apiClient
    .post<{
      success: boolean;
      data: { user: User; accessToken: string };
    }>('/auth/refresh')
    .then((response) => {
      setAccessToken(response.data.data.accessToken);
      return response.data.data;
    })
    .finally(() => {
      inflightRefreshPromise = null;
    });

  return inflightRefreshPromise;
}

export async function logoutApi() {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function getMeApi() {
  const response = await apiClient.get<{
    success: boolean;
    data: { user: User };
  }>('/auth/me');
  return response.data.data.user;
}

export async function forgotPasswordApi(email: string) {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    debugToken?: string;
  }>('/auth/forgot-password', { email });
  return response.data;
}

export async function resetPasswordApi(token: string, newPassword: string) {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
  }>('/auth/reset-password', { token, newPassword });
  return response.data;
}

export async function updateProfileApi(data: { name?: string; avatarUrl?: string | null }) {
  const response = await apiClient.patch<{
    success: boolean;
    message: string;
    data: { profile: User };
  }>('/users/profile', data);
  return response.data.data.profile;
}

export async function changePasswordApi(currentPassword: string, newPassword: string) {
  const response = await apiClient.patch<{
    success: boolean;
    message: string;
  }>('/users/change-password', { currentPassword, newPassword });
  return response.data;
}

export async function createOrganizationApi(data: { name: string; description?: string }) {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    data: { organization: Organization };
  }>('/organizations', data);
  return response.data.data.organization;
}

export async function getOrganizationsApi() {
  const response = await apiClient.get<{
    success: boolean;
    data: { organizations: Organization[] };
  }>('/organizations');
  return response.data.data.organizations;
}

export async function getOrganizationByIdApi(organizationId: string) {
  const response = await apiClient.get<{
    success: boolean;
    data: { organization: any };
  }>(`/organizations/${organizationId}`);
  return response.data.data.organization;
}
