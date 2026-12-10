import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DonutChartCard, LineTrendChartCard } from '../components/analytics/AnalyticsCharts';
import { PriorityBadge } from '../components/issues/PriorityBadge';
import { IssueStatusBadge } from '../components/issues/IssueStatusBadge';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { NotificationBell } from '../components/notifications/NotificationBell';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockGetUnreadCount = vi.fn();
const mockListNotifications = vi.fn();
const mockMarkAllRead = vi.fn();
vi.mock('../services/notification.service', () => ({
  notificationService: {
    getUnreadCount: (...args: unknown[]) => mockGetUnreadCount(...args),
    list: (...args: unknown[]) => mockListNotifications(...args),
    markAllRead: (...args: unknown[]) => mockMarkAllRead(...args),
    markAsRead: vi.fn(),
    deleteNotification: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Phase 8 Frontend Component Verification', () => {
  it('renders DonutChartCard metrics, percentages, and empty state with Navy/Teal palette', () => {
    const { container } = render(
      <DonutChartCard
        title="Task Status Distribution"
        subtitle="Workspace summary"
        segments={[
          { label: 'Done', value: 6, color: '#14B8A6' },
          { label: 'In Progress', value: 4, color: '#101C2C' },
        ]}
      />
    );

    expect(screen.getByText('Task Status Distribution')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('6 (60%)')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/purple|violet|indigo/i);

    render(
      <DonutChartCard
        title="Empty Distribution"
        segments={[{ label: 'Todo', value: 0, color: '#14B8A6' }]}
        emptyText="Nothing recorded"
      />
    );
    expect(screen.getByText('Nothing recorded')).toBeInTheDocument();
  });

  it('renders LineTrendChartCard trend paths and legend labels', () => {
    render(
      <LineTrendChartCard
        title="Task Completion Trends"
        primaryLabel="Completed"
        secondaryLabel="Created"
        points={[
          { label: '2026-12-01', primary: 3, secondary: 5 },
          { label: '2026-12-02', primary: 7, secondary: 6 },
        ]}
      />
    );

    expect(screen.getByText('Task Completion Trends')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Created')).toBeInTheDocument();
  });

  it('renders PriorityBadge and IssueStatusBadge cleanly without purple classes', () => {
    const { container } = render(
      <div>
        <PriorityBadge priority="URGENT" />
        <PriorityBadge priority="MEDIUM" size="sm" />
        <IssueStatusBadge status="IN_PROGRESS" />
        <IssueStatusBadge status="RESOLVED" />
      </div>
    );

    expect(screen.getByText('Urgent Fix')).toBeInTheDocument();
    expect(screen.getByText('Medium Priority')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Resolved')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/purple|violet|indigo/i);
  });

  it('ProtectedRoute redirects unauthenticated users to /login and renders children when authenticated', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      organizations: [],
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Private Dashboard</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Login Screen')).toBeInTheDocument();

    cleanup();
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Amina', email: 'amina@devflow.ai' },
      loading: false,
      organizations: [{ id: 'org1', name: 'Core Org' }],
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute requireOrg>
                <div>Private Dashboard</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Private Dashboard')).toBeInTheDocument();
  });

  it('NotificationBell fetches unread count and opens dropdown notifications list', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Dev', email: 'dev@devflow.ai' },
      activeOrg: { id: 'org1', name: 'Core Org' },
    });
    mockGetUnreadCount.mockResolvedValue(2);
    mockListNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'n1',
          type: 'TASK_ASSIGNED',
          title: 'Task Assigned: CORE-12',
          message: 'You were assigned production readiness.',
          isRead: false,
          createdAt: new Date().toISOString(),
          linkUrl: '/projects/p1',
        },
      ],
      unreadCount: 2,
      total: 1,
    });

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument();
    });

    const bellButton = screen.getByRole('button');
    fireEvent.click(bellButton);

    await waitFor(() => {
      expect(screen.getByText('Task Assigned: CORE-12')).toBeInTheDocument();
    });
  });
});
