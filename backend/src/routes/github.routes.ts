import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import {
  authorizeGitHubHandler,
  connectRepoHandler,
  createLinkHandler,
  disconnectGitHubHandler,
  disconnectRepoHandler,
  getGitHubStatusHandler,
  githubCallbackHandler,
  githubWebhookHandler,
  listAvailableReposHandler,
  listBranchesHandler,
  listCommitsHandler,
  listConnectedReposHandler,
  listLinksHandler,
  listPullRequestsHandler,
  refreshInstallationHandler,
  removeLinkHandler,
  syncRepoHandler,
} from '../controllers/github.controller';

const router = Router();

// Public webhook endpoint (verified via HMAC SHA-256 X-Hub-Signature-256)
router.post('/webhook', githubWebhookHandler);

// All user-facing GitHub integration routes require JWT authentication
router.use(authenticate);

// Account connection & authorization
router.get('/status', getGitHubStatusHandler);
router.post('/authorize', authorizeGitHubHandler);
router.post('/callback', githubCallbackHandler);
router.get('/callback', githubCallbackHandler);
router.post('/disconnect', disconnectGitHubHandler);
router.post('/installations/:installationId/refresh', refreshInstallationHandler);

// Repository discovery, connection & sync
router.get('/repositories/available', listAvailableReposHandler);
router.get('/repositories', listConnectedReposHandler);
router.post('/repositories/connect', connectRepoHandler);
router.get('/repos/available', listAvailableReposHandler);
router.get('/repos', listConnectedReposHandler);
router.post('/repos/connect', connectRepoHandler);
router.delete('/repositories/:repositoryId', disconnectRepoHandler);
router.post('/repositories/:repositoryId/sync', syncRepoHandler);

// Commits, pull requests & branches
router.get('/repositories/:repositoryId/commits', listCommitsHandler);
router.get('/repositories/:repositoryId/pull-requests', listPullRequestsHandler);
router.get('/repositories/:repositoryId/branches', listBranchesHandler);

// Task & issue linking
router.get('/links', listLinksHandler);
router.post('/links', createLinkHandler);
router.delete('/links/:linkId', removeLinkHandler);

export default router;
