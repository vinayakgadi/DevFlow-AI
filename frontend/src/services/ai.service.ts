import { apiClient } from './api';

export interface AIStatus {
  configured: boolean;
  model: string;
  supportedModels: string[];
  timeoutMs: number;
}

export interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AIConversationSummary {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
  project?: { id: string; key: string; name: string } | null;
  _count?: { interactions: number };
}

export interface AIInteractionRecord {
  id: string;
  operationType:
    | 'CHAT'
    | 'TASK_GENERATION'
    | 'ISSUE_ANALYSIS'
    | 'TEST_CASE_GENERATION'
    | 'SPRINT_SUMMARY'
    | 'PROJECT_RISK_ANALYSIS';
  inputMetadata: any;
  generatedResult: any;
  model: string;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  createdAt: string;
}

export interface AIConversationDetail extends AIConversationSummary {
  interactions: AIInteractionRecord[];
}

export interface ChatResponse {
  conversationId: string;
  interactionId: string;
  reply: string;
  model: string;
  usage: TokenUsage;
  createdAt: string;
}

export interface GeneratedTaskDraft {
  title: string;
  description: string;
  acceptanceCriteria: string[];
  suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  estimatedComplexity: 'XS' | 'S' | 'M' | 'L' | 'XL';
  suggestedSubtasks: string[];
  implementationSteps: string[];
}

export interface TaskGenerationResponse {
  interactionId: string;
  savedToDatabase: boolean;
  requiresUserConfirmation: boolean;
  summary: string;
  tasks: GeneratedTaskDraft[];
  model: string;
  usage: TokenUsage;
}

export interface IssueAnalysisResult {
  possibleRootCauses: string[];
  investigationSteps: string[];
  affectedComponents: string[];
  debuggingApproach: string;
  suggestedSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  severityReasoning: string;
  suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  priorityReasoning: string;
  potentialFixes: string[];
}

export interface AnalyzeIssueResponse {
  interactionId: string;
  issueId: string;
  issueKey: string;
  isAIGeneratedSuggestion: boolean;
  disclaimer: string;
  analysis: IssueAnalysisResult;
  model: string;
  usage: TokenUsage;
}

export interface TestCaseItem {
  id: string;
  title: string;
  preconditions: string;
  steps: string[];
  expectedResult: string;
}

export interface AutomationScenario {
  framework: string;
  testName: string;
  description: string;
  codeSnippet: string;
}

export interface TestCaseGenerationResponse {
  interactionId: string;
  overview: string;
  positiveTestCases: TestCaseItem[];
  negativeTestCases: TestCaseItem[];
  boundaryTestCases: TestCaseItem[];
  validationScenarios: TestCaseItem[];
  automationScenarios: AutomationScenario[];
  model: string;
  usage: TokenUsage;
}

export interface SprintSummaryResponse {
  interactionId: string;
  metrics: {
    sprintId: string;
    sprintName: string;
    sprintStatus: string;
    sprintGoal?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    totalTasks: number;
    completedCount: number;
    inProgressCount: number;
    inReviewCount: number;
    pendingCount: number;
    overdueCount: number;
    progressPercentage: number;
    completedTasks: { taskKey: string; title: string }[];
    inProgressTasks: { taskKey: string; title: string; assignee: string }[];
    pendingTasks: { taskKey: string; title: string; priority: string }[];
    overdueTasks: { taskKey: string; title: string; dueDate?: string }[];
    urgentProjectBugs: { issueKey: string; title: string; severity: string; status: string }[];
  };
  aiSummary: {
    executiveSummary: string;
    deliveryRisks: string[];
    suggestedNextActions: string[];
  };
  model: string;
  usage: TokenUsage;
}

export interface ProjectRiskItem {
  category:
    | 'OVERDUE_TASKS'
    | 'UNRESOLVED_BUGS'
    | 'WORKLOAD_IMBALANCE'
    | 'SPRINT_DELIVERY'
    | 'SCHEDULE_DELAY';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  reason: string;
  recommendation: string;
}

export interface ProjectRiskResponse {
  interactionId: string;
  projectFacts: {
    projectKey: string;
    projectName: string;
    projectStatus: string;
    totalTasks: number;
    overdueTasksCount: number;
    unassignedActiveTasks: number;
    totalIssues: number;
    highPriorityUnresolvedBugsCount: number;
    workloadByDeveloper: {
      developerName: string;
      activeTaskCount: number;
      activeBugCount: number;
      totalActiveItems: number;
    }[];
  };
  isAdvisoryOnly: boolean;
  disclaimer: string;
  riskAnalysis: {
    overallAssessment: string;
    risks: ProjectRiskItem[];
    potentialDelayReasons: string[];
    mitigationRecommendations: string[];
  };
  model: string;
  usage: TokenUsage;
}

export const aiService = {
  async getStatus(): Promise<AIStatus> {
    const res = await apiClient.get<{ success: boolean; data: { status: AIStatus } }>('/ai/status');
    return res.data.data.status;
  },

  async listConversations(organizationId: string): Promise<AIConversationSummary[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { conversations: AIConversationSummary[] };
    }>('/ai/conversations', { params: { organizationId } });
    return res.data.data.conversations;
  },

  async getConversation(conversationId: string): Promise<AIConversationDetail> {
    const res = await apiClient.get<{
      success: boolean;
      data: { conversation: AIConversationDetail };
    }>(`/ai/conversations/${conversationId}`);
    return res.data.data.conversation;
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await apiClient.delete(`/ai/conversations/${conversationId}`);
  },

  async chat(payload: {
    organizationId: string;
    projectId?: string | null;
    conversationId?: string | null;
    message: string;
  }): Promise<ChatResponse> {
    const res = await apiClient.post<{ success: boolean; data: ChatResponse }>('/ai/chat', payload);
    return res.data.data;
  },

  async generateTasks(payload: {
    organizationId: string;
    projectId?: string | null;
    requirement: string;
    count?: number;
  }): Promise<TaskGenerationResponse> {
    const res = await apiClient.post<{ success: boolean; data: TaskGenerationResponse }>(
      '/ai/generate-tasks',
      payload
    );
    return res.data.data;
  },

  async analyzeIssue(payload: {
    issueId: string;
    additionalContext?: string;
  }): Promise<AnalyzeIssueResponse> {
    const res = await apiClient.post<{ success: boolean; data: AnalyzeIssueResponse }>(
      '/ai/analyze-issue',
      payload
    );
    return res.data.data;
  },

  async generateTestCases(payload: {
    organizationId: string;
    projectId?: string | null;
    taskId?: string | null;
    requirement?: string;
    includeAutomation?: boolean;
  }): Promise<TestCaseGenerationResponse> {
    const res = await apiClient.post<{ success: boolean; data: TestCaseGenerationResponse }>(
      '/ai/generate-test-cases',
      payload
    );
    return res.data.data;
  },

  async summarizeSprint(sprintId: string): Promise<SprintSummaryResponse> {
    const res = await apiClient.post<{ success: boolean; data: SprintSummaryResponse }>(
      '/ai/summarize-sprint',
      { sprintId }
    );
    return res.data.data;
  },

  async analyzeProjectRisks(projectId: string): Promise<ProjectRiskResponse> {
    const res = await apiClient.post<{ success: boolean; data: ProjectRiskResponse }>(
      '/ai/analyze-project-risks',
      { projectId }
    );
    return res.data.data;
  },
};
