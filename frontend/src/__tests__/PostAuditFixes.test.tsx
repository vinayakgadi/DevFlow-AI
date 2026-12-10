import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { AxiosError } from 'axios';
import { CreateTaskModal } from '../components/tasks/CreateTaskModal';
import { CreateProjectModal } from '../components/projects/CreateProjectModal';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { TasksPage } from '../pages/TasksPage';
import { apiClient, createNormalizedApiError, resolveApiBaseUrl } from '../services/api';
import { refreshApi } from '../services/auth.service';

const mockCreateTask = vi.fn();
const mockGetTasks = vi.fn();
const mockUpdateTask = vi.fn();
const mockCreateProject = vi.fn();
const mockGetProjects = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../services/task.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/task.service')>();
  return {
    ...actual,
    createTask: (...args: unknown[]) => mockCreateTask(...args),
    getTasks: (...args: unknown[]) => mockGetTasks(...args),
    updateTask: (...args: unknown[]) => mockUpdateTask(...args),
  };
});

vi.mock('../services/project.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/project.service')>();
  return {
    ...actual,
    createProject: (...args: unknown[]) => mockCreateProject(...args),
    getProjects: (...args: unknown[]) => mockGetProjects(...args),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Post-Audit Bug Fix Regressions (BUG-01 to BUG-05)', () => {
  it('BUG-01: CreateTaskModal sends assigneeId (never assignedToId) when creating assigned tasks', async () => {
    mockCreateTask.mockResolvedValue({
      id: 'task-1',
      taskKey: 'AUD-1',
      title: 'Assigned API fix',
      description: null,
      projectId: 'proj-1',
      creatorId: 'user-a',
      assigneeId: 'user-b',
      sprintId: null,
      status: 'TODO',
      priority: 'HIGH',
      order: 0,
      dueDate: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const onTaskCreated = vi.fn();
    const onClose = vi.fn();

    render(
      <CreateTaskModal
        projectId="proj-1"
        projectMembers={[
          {
            id: 'pm-1',
            projectId: 'proj-1',
            userId: 'user-b',
            joinedAt: new Date().toISOString(),
            user: { id: 'user-b', name: 'Devon Member', email: 'devon@devflow.ai' },
          },
        ]}
        sprints={[]}
        onClose={onClose}
        onTaskCreated={onTaskCreated}
      />
    );

    const titleInput = screen.getByPlaceholderText(/Implement user authentication/i);
    fireEvent.change(titleInput, { target: { value: 'Assigned API fix' } });

    const selects = screen.getAllByRole('combobox');
    // selects: [Status, Priority, Assignee, Sprint]
    fireEvent.change(selects[2], { target: { value: 'user-b' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Task/i }));

    await waitFor(() => {
      expect(mockCreateTask).toHaveBeenCalledTimes(1);
    });

    const sentPayload = mockCreateTask.mock.calls[0][0];
    expect(sentPayload.assigneeId).toBe('user-b');
    expect(sentPayload.assignedToId).toBeUndefined();
    expect(onTaskCreated).toHaveBeenCalledTimes(1);
  });

  it('BUG-01: KanbanBoard filters accurately by task.assigneeId and UNASSIGNED', () => {
    const tasks: any[] = [
      {
        id: 't1',
        taskKey: 'BUG-1',
        title: 'Assigned Card',
        description: null,
        projectId: 'proj-1',
        creatorId: 'user-a',
        assigneeId: 'user-b',
        assignee: { id: 'user-b', name: 'Devon Member', email: 'devon@devflow.ai' },
        sprintId: null,
        status: 'TODO',
        priority: 'MEDIUM',
        order: 0,
        dueDate: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 't2',
        taskKey: 'BUG-2',
        title: 'Unassigned Card',
        description: null,
        projectId: 'proj-1',
        creatorId: 'user-a',
        assigneeId: null,
        assignee: null,
        sprintId: null,
        status: 'TODO',
        priority: 'LOW',
        order: 1,
        dueDate: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    render(
      <KanbanBoard
        projectId="proj-1"
        tasks={tasks}
        projectMembers={[
          {
            id: 'pm-1',
            projectId: 'proj-1',
            userId: 'user-b',
            joinedAt: new Date().toISOString(),
            user: { id: 'user-b', name: 'Devon Member', email: 'devon@devflow.ai' },
          },
        ]}
        sprints={[]}
        onTasksChange={vi.fn()}
      />
    );

    expect(screen.getByText('Assigned Card')).toBeInTheDocument();
    expect(screen.getByText('Unassigned Card')).toBeInTheDocument();

    const assigneeSelect = screen.getByDisplayValue('All Assignees');
    fireEvent.change(assigneeSelect, { target: { value: 'user-b' } });
    expect(screen.getByText('Assigned Card')).toBeInTheDocument();
    expect(screen.queryByText('Unassigned Card')).not.toBeInTheDocument();

    fireEvent.change(assigneeSelect, { target: { value: 'UNASSIGNED' } });
    expect(screen.queryByText('Assigned Card')).not.toBeInTheDocument();
    expect(screen.getByText('Unassigned Card')).toBeInTheDocument();
  });

  it('BUG-02: CreateProjectModal sends targetDate (never dueDate)', async () => {
    mockCreateProject.mockResolvedValue({
      id: 'proj-1',
      name: 'Release 2',
      key: 'REL2',
      description: null,
      organizationId: 'org-1',
      projectManagerId: 'user-a',
      status: 'ACTIVE',
      startDate: '2026-12-07T00:00:00.000Z',
      targetDate: '2026-12-31T00:00:00.000Z',
      repositoryUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    render(
      <CreateProjectModal
        organizationId="org-1"
        onClose={vi.fn()}
        onProjectCreated={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('DevFlow Core Engine'), {
      target: { value: 'Release 2' },
    });
    fireEvent.change(screen.getByPlaceholderText('CORE'), {
      target: { value: 'REL2' },
    });

    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-12-07' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-12-31' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Project/i }));

    await waitFor(() => {
      expect(mockCreateProject).toHaveBeenCalledTimes(1);
    });

    const sentPayload = mockCreateProject.mock.calls[0][0];
    expect(sentPayload.targetDate).toBe(new Date('2026-12-31').toISOString());
    expect(sentPayload.dueDate).toBeUndefined();
  });

  it('BUG-01 & BUG-03: TasksPage passes active organizationId and assigneeId when Assigned to Me is toggled', async () => {
    mockUseAuth.mockReturnValue({
      activeOrg: { id: 'org-isolated-1', name: 'Isolated Org' },
      user: { id: 'user-me', name: 'Me', email: 'me@devflow.ai' },
    });
    mockGetProjects.mockResolvedValue([]);
    mockGetTasks.mockResolvedValue([]);

    render(<TasksPage />);

    await waitFor(() => {
      expect(mockGetTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-isolated-1',
          assigneeId: undefined,
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Assigned to Me/i }));

    await waitFor(() => {
      expect(mockGetTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          organizationId: 'org-isolated-1',
          assigneeId: 'user-me',
        })
      );
    });
  });

  it('BUG-04: createNormalizedApiError preserves backend validation message, details (4xx only), and .response', () => {
    const err400 = new AxiosError<any>(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as any,
        data: {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request input parameters',
            details: [{ message: 'Sprint start date must be before end date' }],
          },
        },
      }
    );

    const normalized400 = createNormalizedApiError(err400);
    expect(normalized400.message).toBe(
      'Invalid request input parameters: Sprint start date must be before end date'
    );
    expect((normalized400.response?.data as any)?.error?.message).toBe(
      'Invalid request input parameters'
    );

    const err500 = new AxiosError<any>(
      'Request failed with status code 500',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        status: 500,
        statusText: 'Internal Server Error',
        headers: {},
        config: {} as any,
        data: {
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'An unexpected server error occurred',
            details: [{ message: 'Internal stack secret should never append' }],
          },
        },
      }
    );

    const normalized500 = createNormalizedApiError(err500);
    expect(normalized500.message).toBe('An unexpected server error occurred');
  });

  it('BUG-05: resolveApiBaseUrl aligns loopback host (localhost vs 127.0.0.1) while keeping production URLs unchanged', () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, hostname: '127.0.0.1' },
    });
    expect(resolveApiBaseUrl('http://localhost:5000/api')).toBe('http://127.0.0.1:5000/api');
    expect(resolveApiBaseUrl('https://api.devflow.ai/api')).toBe('https://api.devflow.ai/api');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, hostname: 'localhost' },
    });
    expect(resolveApiBaseUrl('http://127.0.0.1:5000/api')).toBe('http://localhost:5000/api');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('BUG-05: refreshApi deduplicates concurrent StrictMode mount calls into a single /auth/refresh request', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        success: true,
        data: {
          accessToken: 'single-flight-access-token',
          user: { id: 'u1', email: 'u@devflow.ai', name: 'User', isSuperAdmin: false, createdAt: '', memberships: [] },
        },
      },
    } as any);

    const [res1, res2] = await Promise.all([refreshApi(), refreshApi()]);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(res1.accessToken).toBe('single-flight-access-token');
    expect(res2.accessToken).toBe('single-flight-access-token');
    postSpy.mockRestore();
  });
});
