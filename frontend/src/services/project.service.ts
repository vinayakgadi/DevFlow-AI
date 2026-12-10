import { apiClient } from './api';

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string | null;
  organizationId: string;
  projectManagerId: string;
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
  startDate: string | null;
  targetDate: string | null;
  repositoryUrl: string | null;
  createdAt: string;
  updatedAt: string;
  projectManager?: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
  members?: ProjectMember[];
  _count?: {
    tasks?: number;
    sprints?: number;
    members?: number;
  };
  currentUserOrgRole?: string;
}

export interface CreateProjectInput {
  name: string;
  key: string;
  description?: string;
  organizationId: string;
  startDate?: string;
  targetDate?: string;
  status?: Project['status'];
  repositoryUrl?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  status?: Project['status'];
  startDate?: string | null;
  targetDate?: string | null;
  projectManagerId?: string;
  repositoryUrl?: string | null;
}

export async function getProjects(organizationId: string): Promise<Project[]> {
  const response = await apiClient.get<{ success: boolean; data: { projects: Project[] } }>(
    `/projects?organizationId=${organizationId}`
  );
  return response.data.data.projects;
}

export async function getProjectById(projectId: string): Promise<Project> {
  const response = await apiClient.get<{ success: boolean; data: { project: Project } }>(
    `/projects/${projectId}`
  );
  return response.data.data.project;
}

export async function createProject(data: CreateProjectInput): Promise<Project> {
  const response = await apiClient.post<{ success: boolean; data: { project: Project } }>(
    '/projects',
    data
  );
  return response.data.data.project;
}

export async function updateProject(projectId: string, data: UpdateProjectInput): Promise<Project> {
  const response = await apiClient.patch<{ success: boolean; data: { project: Project } }>(
    `/projects/${projectId}`,
    data
  );
  return response.data.data.project;
}

export async function deleteProject(projectId: string): Promise<void> {
  await apiClient.delete(`/projects/${projectId}`);
}

export async function getProjectMembers(projectId: string): Promise<ProjectMember[]> {
  const response = await apiClient.get<{ success: boolean; data: { members: ProjectMember[] } }>(
    `/projects/${projectId}/members`
  );
  return response.data.data.members;
}

export async function addProjectMember(projectId: string, userId: string): Promise<ProjectMember> {
  const response = await apiClient.post<{ success: boolean; data: { member: ProjectMember } }>(
    `/projects/${projectId}/members`,
    { userId }
  );
  return response.data.data.member;
}

export async function removeProjectMember(projectId: string, userId: string): Promise<void> {
  await apiClient.delete(`/projects/${projectId}/members/${userId}`);
}

export const projectService = {
  getProjects: async (params?: { organizationId?: string }) => {
    const orgId = params?.organizationId || '';
    const projects = await getProjects(orgId);
    return { projects };
  },
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  getProjectMembers: async (projectId: string) => {
    const members = await getProjectMembers(projectId);
    return { members };
  },
  addProjectMember,
  removeProjectMember,
};

