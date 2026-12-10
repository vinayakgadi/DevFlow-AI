import { Request, Response, NextFunction, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { authenticate } from '../middlewares/auth.middleware';
import { AppError } from '../middlewares/errorHandler';
import {
  getAIStatusHandler,
  testAIConnectivityHandler,
  listConversationsHandler,
  getConversationHandler,
  deleteConversationHandler,
  listInteractionsHandler,
  chatHandler,
  generateTasksHandler,
  analyzeIssueHandler,
  generateTestCasesHandler,
  summarizeSprintHandler,
  analyzeProjectRisksHandler,
} from '../controllers/ai.controller';

const router = Router();
const AI_MAX_PAYLOAD_BYTES = 64 * 1024; // 64KB

// Enforce strict 64KB payload size limit on AI endpoints even when global json() middleware ran earlier
router.use((req: Request, _res: Response, next: NextFunction) => {
  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > AI_MAX_PAYLOAD_BYTES) {
    return next(new AppError('AI request payload exceeds maximum allowed size of 64KB', 413));
  }
  if (req.body && Buffer.byteLength(JSON.stringify(req.body), 'utf8') > AI_MAX_PAYLOAD_BYTES) {
    return next(new AppError('AI request payload exceeds maximum allowed size of 64KB', 413));
  }
  next();
});

// All AI endpoints require authenticated JWT session
router.use(authenticate);

// Dedicated AI Rate Limiter (protects Gemini quota & prevents abuse)
const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 40 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AI_RATE_LIMIT_EXCEEDED',
      message: 'Too many AI assistant requests. Please wait before trying again.',
    },
  },
});

// Status, Connectivity Check & Conversation Management
router.get('/status', getAIStatusHandler);
router.post('/test', aiRateLimiter, testAIConnectivityHandler);
router.get('/conversations', listConversationsHandler);
router.get('/conversations/:conversationId', getConversationHandler);
router.delete('/conversations/:conversationId', deleteConversationHandler);
router.get('/history', listInteractionsHandler);

// Core AI Engineering Capabilities
router.post('/chat', aiRateLimiter, chatHandler);
router.post('/generate-tasks', aiRateLimiter, generateTasksHandler);
router.post('/analyze-issue', aiRateLimiter, analyzeIssueHandler);
router.post('/generate-test-cases', aiRateLimiter, generateTestCasesHandler);
router.post('/summarize-sprint', aiRateLimiter, summarizeSprintHandler);
router.post('/analyze-project-risks', aiRateLimiter, analyzeProjectRisksHandler);

export default router;
