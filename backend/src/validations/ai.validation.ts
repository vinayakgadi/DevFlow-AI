import { z } from 'zod';

// ==========================================
// REQUEST VALIDATION SCHEMAS
// ==========================================

export const aiChatSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
  projectId: z.string().uuid('Invalid project ID').optional().nullable(),
  conversationId: z.string().uuid('Invalid conversation ID').optional().nullable(),
  message: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(6000, 'Message exceeds maximum length of 6000 characters'),
});

export const generateTasksSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
  projectId: z.string().uuid('Invalid project ID').optional().nullable(),
  requirement: z
    .string()
    .trim()
    .min(10, 'Requirement must be at least 10 characters long')
    .max(8000, 'Requirement exceeds maximum length of 8000 characters'),
  count: z.number().int().min(1).max(10).optional().default(4),
});

export const analyzeIssueSchema = z.object({
  issueId: z.string().uuid('Invalid issue ID'),
  additionalContext: z
    .string()
    .trim()
    .max(3000, 'Additional context exceeds maximum length of 3000 characters')
    .optional(),
});

export const generateTestCasesSchema = z
  .object({
    organizationId: z.string().uuid('Invalid organization ID'),
    projectId: z.string().uuid('Invalid project ID').optional().nullable(),
    taskId: z.string().uuid('Invalid task ID').optional().nullable(),
    requirement: z
      .string()
      .trim()
      .max(6000, 'Requirement exceeds maximum length of 6000 characters')
      .optional(),
    includeAutomation: z.boolean().optional().default(true),
  })
  .refine(
    (data) => Boolean(data.taskId || (data.requirement && data.requirement.trim().length >= 5)),
    {
      message: 'Either an existing taskId or a requirement (min 5 characters) must be provided',
    }
  );

export const summarizeSprintSchema = z.object({
  sprintId: z.string().uuid('Invalid sprint ID'),
});

export const analyzeProjectRisksSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
});

// ==========================================
// STRUCTURED AI RESPONSE SCHEMAS (ZOD)
// ==========================================

export const generatedTaskItemSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  acceptanceCriteria: z.array(z.string()).min(1),
  suggestedPriority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  estimatedComplexity: z.enum(['XS', 'S', 'M', 'L', 'XL']),
  suggestedSubtasks: z.array(z.string()).default([]),
  implementationSteps: z.array(z.string()).default([]),
});

export const taskGenerationResponseSchema = z.object({
  summary: z.string().min(1),
  tasks: z.array(generatedTaskItemSchema).min(1),
});

export const issueAnalysisResponseSchema = z.object({
  possibleRootCauses: z.array(z.string()).min(1),
  investigationSteps: z.array(z.string()).min(1),
  affectedComponents: z.array(z.string()).min(1),
  debuggingApproach: z.string().min(1),
  suggestedSeverity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  severityReasoning: z.string().min(1),
  suggestedPriority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  priorityReasoning: z.string().min(1),
  potentialFixes: z.array(z.string()).min(1),
});

export const testCaseItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  preconditions: z.string().optional().default(''),
  steps: z.array(z.string()).min(1),
  expectedResult: z.string().min(1),
});

export const testCaseGenerationResponseSchema = z.object({
  overview: z.string().min(1),
  positiveTestCases: z.array(testCaseItemSchema).min(1),
  negativeTestCases: z.array(testCaseItemSchema).min(1),
  boundaryTestCases: z.array(testCaseItemSchema).min(1),
  validationScenarios: z.array(testCaseItemSchema).min(1),
  automationScenarios: z
    .array(
      z.object({
        framework: z.string().min(1),
        testName: z.string().min(1),
        description: z.string().min(1),
        codeSnippet: z.string().optional().default(''),
      })
    )
    .default([]),
});

export const sprintSummaryAIResponseSchema = z.object({
  executiveSummary: z.string().min(1),
  deliveryRisks: z.array(z.string()).default([]),
  suggestedNextActions: z.array(z.string()).min(1),
});

export const riskItemSchema = z.object({
  category: z.enum([
    'OVERDUE_TASKS',
    'UNRESOLVED_BUGS',
    'WORKLOAD_IMBALANCE',
    'SPRINT_DELIVERY',
    'SCHEDULE_DELAY',
  ]),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  title: z.string().min(1),
  reason: z.string().min(1),
  recommendation: z.string().min(1),
});

export const projectRiskAIResponseSchema = z.object({
  overallAssessment: z.string().min(1),
  risks: z.array(riskItemSchema).default([]),
  potentialDelayReasons: z.array(z.string()).default([]),
  mitigationRecommendations: z.array(z.string()).default([]),
});

export type AIChatInput = z.infer<typeof aiChatSchema>;
export type GenerateTasksInput = z.infer<typeof generateTasksSchema>;
export type AnalyzeIssueInput = z.infer<typeof analyzeIssueSchema>;
export type GenerateTestCasesInput = z.infer<typeof generateTestCasesSchema>;
export type SummarizeSprintInput = z.infer<typeof summarizeSprintSchema>;
export type AnalyzeProjectRisksInput = z.infer<typeof analyzeProjectRisksSchema>;
