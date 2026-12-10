import { Request, Response, NextFunction } from 'express';
import {
  aiChatSchema,
  generateTasksSchema,
  analyzeIssueSchema,
  generateTestCasesSchema,
  summarizeSprintSchema,
  analyzeProjectRisksSchema,
} from '../validations/ai.validation';
import {
  getAIStatusInfo,
  testAIConnectivity,
  listAIConversations,
  getAIConversationById,
  deleteAIConversation,
  listAIInteractions,
  chatWithAssistant,
  generateTasksFromRequirement,
  analyzeIssueWithAI,
  generateTestCasesWithAI,
  summarizeSprintWithAI,
  analyzeProjectRisksWithAI,
} from '../services/ai.service';
import { AppError } from '../middlewares/errorHandler';

export async function getAIStatusHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = getAIStatusInfo();
    res.status(200).json({
      success: true,
      data: { status },
    });
  } catch (error) {
    next(error);
  }
}

export async function testAIConnectivityHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const connectivity = await testAIConnectivity();
    res.status(200).json({
      success: true,
      data: { connectivity },
    });
  } catch (error) {
    next(error);
  }
}

export async function listConversationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const organizationId = req.query.organizationId as string;
    if (!organizationId) {
      throw new AppError('organizationId query parameter is required', 400);
    }

    const conversations = await listAIConversations(userId, organizationId);
    res.status(200).json({
      success: true,
      data: { conversations },
    });
  } catch (error) {
    next(error);
  }
}

export async function getConversationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const conversationId = req.params.conversationId as string;

    const conversation = await getAIConversationById(userId, conversationId);
    res.status(200).json({
      success: true,
      data: { conversation },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteConversationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const conversationId = req.params.conversationId as string;

    const result = await deleteAIConversation(userId, conversationId);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}

export async function listInteractionsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const organizationId = req.query.organizationId as string;
    const projectId = req.query.projectId as string | undefined;

    if (!organizationId) {
      throw new AppError('organizationId query parameter is required', 400);
    }

    const interactions = await listAIInteractions(userId, organizationId, projectId);
    res.status(200).json({
      success: true,
      data: { interactions },
    });
  } catch (error) {
    next(error);
  }
}

export async function chatHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = aiChatSchema.parse(req.body);
    const result = await chatWithAssistant(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function generateTasksHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = generateTasksSchema.parse(req.body);
    const result = await generateTasksFromRequirement(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function analyzeIssueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = analyzeIssueSchema.parse(req.body);
    const result = await analyzeIssueWithAI(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function generateTestCasesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = generateTestCasesSchema.parse(req.body);
    const result = await generateTestCasesWithAI(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function summarizeSprintHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = summarizeSprintSchema.parse(req.body);
    const result = await summarizeSprintWithAI(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function analyzeProjectRisksHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const validated = analyzeProjectRisksSchema.parse(req.body);
    const result = await analyzeProjectRisksWithAI(userId, validated);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
