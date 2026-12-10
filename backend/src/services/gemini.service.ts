import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env, envDiagnostics, SUPPORTED_GEMINI_MODELS } from '../config/env';
import { AppError } from '../middlewares/errorHandler';

export interface GeminiTokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface GeminiGenerationResult {
  text: string;
  model: string;
  usage: GeminiTokenUsage;
}

export interface GeminiGenerateParams {
  systemInstruction: string;
  prompt: string;
  responseMimeType?: 'text/plain' | 'application/json';
  temperature?: number;
  timeoutMs?: number;
}

export type GeminiExecutor = (params: GeminiGenerateParams) => Promise<GeminiGenerationResult>;

let customExecutorForTesting: GeminiExecutor | null = null;

/**
 * Allows automated tests to inject a deterministic mock executor or simulate
 * timeouts, rate limits, and malformed responses without calling the external API.
 */
export function setGeminiExecutorForTesting(executor: GeminiExecutor | null): void {
  customExecutorForTesting = executor;
}

function getGeminiApiKey(): string {
  const raw = process.env.GEMINI_API_KEY ?? env.GEMINI_API_KEY ?? '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

export function getGeminiKeyState(): 'configured' | 'missing' | 'placeholder' {
  const key = getGeminiApiKey();
  if (!key) return 'missing';
  const upper = key.toUpperCase();
  if (key.startsWith('replace_with_') || upper.includes('YOUR_API_KEY')) {
    return 'placeholder';
  }
  return 'configured';
}

export function isGeminiConfigured(): boolean {
  return getGeminiKeyState() === 'configured';
}

export function isSupportedGeminiModel(model: string = env.GEMINI_MODEL): boolean {
  return (SUPPORTED_GEMINI_MODELS as readonly string[]).includes(model);
}

export function getGeminiStatus() {
  return {
    configured: isGeminiConfigured(),
    keyStatus: getGeminiKeyState(),
    model: env.GEMINI_MODEL,
    modelSupported: isSupportedGeminiModel(env.GEMINI_MODEL),
    supportedModels: [...SUPPORTED_GEMINI_MODELS],
    timeoutMs: env.GEMINI_TIMEOUT_MS,
    envFileLoaded: envDiagnostics.envFileLoaded,
  };
}

/**
 * Scrubs credential-like strings (API keys, Bearer tokens, JWTs, password fields)
 * before sending any text to Gemini or returning error messages.
 */
export function sanitizeTextForAI(text: string): string {
  if (!text) return '';
  let scrubbed = text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*[:=]\s*["']?)[^\s"',}]+(["']?)/gi, '$1[REDACTED]$2')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .replace(
      /(password|passwordHash|refreshToken|accessToken|apiKey|secret)\s*[:=]\s*["']?[^\s"',}]+["']?/gi,
      '$1=[REDACTED]'
    );

  const activeKey = getGeminiApiKey();
  if (activeKey.length >= 8 && scrubbed.includes(activeKey)) {
    scrubbed = scrubbed.split(activeKey).join('[REDACTED_API_KEY]');
  }
  return scrubbed;
}

function mapGeminiError(error: any): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMsg = String(error?.message || error || '');
  const safeMsg = sanitizeTextForAI(rawMsg);
  const lower = safeMsg.toLowerCase();
  const upper = safeMsg.toUpperCase();
  const status = error?.status || error?.statusCode || error?.code;
  const causeCode = String(error?.cause?.code || error?.code || '');

  if (
    error?.name === 'AbortError' ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return new AppError(
      'AI request timed out while waiting for Google Gemini response. Please try again.',
      504
    );
  }

  if (
    ['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(
      causeCode
    ) ||
    lower.includes('fetch failed') ||
    lower.includes('getaddrinfo') ||
    lower.includes('socket hang up') ||
    lower.includes('network error')
  ) {
    return new AppError(
      'Network error while connecting to Google Gemini API. Verify server internet/DNS connectivity and try again.',
      503
    );
  }

  if (
    status === 404 ||
    upper.includes('NOT_FOUND') ||
    lower.includes('no longer available to new users') ||
    lower.includes('not found for api version') ||
    lower.includes('not supported for generatecontent') ||
    lower.includes('unsupported model') ||
    lower.includes('invalid model')
  ) {
    return new AppError(
      `Configured Gemini model "${env.GEMINI_MODEL}" is unsupported or no longer available for this API key. Try updating GEMINI_MODEL in backend/.env (e.g., gemini-3.1-flash-lite or gemini-3.8-flash).`,
      400
    );
  }

  if (
    status === 503 ||
    upper.includes('UNAVAILABLE') ||
    lower.includes('experiencing high demand')
  ) {
    return new AppError(
      `Google Gemini model "${env.GEMINI_MODEL}" is temporarily unavailable due to high demand (503). Please retry shortly or switch GEMINI_MODEL (e.g., gemini-3.1-flash-lite).`,
      503
    );
  }

  if (
    status === 429 ||
    safeMsg.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('too many requests')
  ) {
    return new AppError(
      'Google Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
      429
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('UNAUTHENTICATED') ||
    upper.includes('PERMISSION_DENIED') ||
    lower.includes('api key not valid') ||
    lower.includes('api key')
  ) {
    return new AppError(
      'Google Gemini API authentication failed (invalid or restricted API key). Ensure backend/.env GEMINI_API_KEY is a valid Gemini API key from Google AI Studio with Generative Language API access enabled.',
      502
    );
  }

  return new AppError(
    `Google Gemini AI service error: ${safeMsg || 'Unexpected upstream failure'}`,
    502
  );
}

async function executeWithGoogleSDK(params: GeminiGenerateParams): Promise<GeminiGenerationResult> {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'Google Gemini API key is not configured on the backend server. Set GEMINI_API_KEY in backend/.env to enable live AI generation.',
      503
    );
  }

  if (!isSupportedGeminiModel(env.GEMINI_MODEL)) {
    throw new AppError(
      `Configured Gemini model "${env.GEMINI_MODEL}" is not supported. Supported models: ${SUPPORTED_GEMINI_MODELS.join(', ')}.`,
      400
    );
  }

  const timeoutMs = params.timeoutMs || env.GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  let timeoutId: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new AppError('AI request timed out while waiting for Google Gemini.', 504));
    }, timeoutMs);
  });

  try {
    const apiKey = getGeminiApiKey();
    const ai = new GoogleGenAI({ apiKey });

    const invokeSdk = () =>
      ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: params.responseMimeType || 'text/plain',
          temperature: params.temperature ?? 0.3,
          abortSignal: controller.signal,
        },
      });

    let response;
    try {
      response = await Promise.race([invokeSdk(), timeoutPromise]);
    } catch (firstErr: any) {
      const mapped = mapGeminiError(firstErr);
      const isTransient503 =
        mapped.statusCode === 503 &&
        String(mapped.message || '').toLowerCase().includes('high demand');
      if (!isTransient503 || controller.signal.aborted) {
        throw firstErr;
      }
      await new Promise((r) => setTimeout(r, 750));
      response = await Promise.race([invokeSdk(), timeoutPromise]);
    }
    const text = response?.text?.trim() || '';

    if (!text) {
      throw new AppError('Google Gemini returned an empty response.', 502);
    }

    return {
      text,
      model: env.GEMINI_MODEL,
      usage: {
        promptTokens: response.usageMetadata?.promptTokenCount,
        completionTokens: response.usageMetadata?.candidatesTokenCount,
        totalTokens: response.usageMetadata?.totalTokenCount,
      },
    };
  } catch (err: any) {
    throw mapGeminiError(err);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function generateAIText(params: GeminiGenerateParams): Promise<GeminiGenerationResult> {
  const executor = customExecutorForTesting || executeWithGoogleSDK;
  const timeoutMs = params.timeoutMs || env.GEMINI_TIMEOUT_MS;

  let timeoutId: NodeJS.Timeout | undefined;
  const timeoutGuard = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new AppError('AI request timed out while waiting for response.', 504));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([
      executor({
        ...params,
        prompt: sanitizeTextForAI(params.prompt),
        systemInstruction: sanitizeTextForAI(params.systemInstruction),
        responseMimeType: params.responseMimeType || 'text/plain',
      }),
      timeoutGuard,
    ]);

    if (!result || !result.text || !result.text.trim()) {
      throw new AppError('AI provider returned an empty response.', 502);
    }

    return result;
  } catch (err: any) {
    throw mapGeminiError(err);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Generates structured JSON from Gemini, strips accidental markdown fences,
 * parses JSON safely, and validates against a strict Zod schema.
 */
export async function generateStructuredJSON<T>(
  params: Omit<GeminiGenerateParams, 'responseMimeType'>,
  schema: z.ZodType<T>
): Promise<{ data: T; model: string; usage: GeminiTokenUsage }> {
  const result = await generateAIText({
    ...params,
    responseMimeType: 'application/json',
  });

  const cleaned = result.text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new AppError(
      'AI returned an invalid JSON payload that could not be parsed safely.',
      502
    );
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError(
      'AI response failed structured output schema validation.',
      502
    );
  }

  return {
    data: validated.data,
    model: result.model,
    usage: result.usage,
  };
}

/**
 * Performs a lightweight live connectivity check against Google Gemini using
 * the configured backend API key and model without exposing any secrets.
 */
export async function testGeminiConnectivity(): Promise<{
  connected: boolean;
  configured: boolean;
  model: string;
  latencyMs: number;
  replyPreview: string;
}> {
  const startedAt = Date.now();
  const result = await executeWithGoogleSDK({
    systemInstruction: 'You are a connectivity probe. Reply concisely.',
    prompt: 'Reply with exactly: OK',
    responseMimeType: 'text/plain',
    temperature: 0,
    timeoutMs: Math.min(env.GEMINI_TIMEOUT_MS, 15000),
  });

  return {
    connected: true,
    configured: true,
    model: result.model,
    latencyMs: Date.now() - startedAt,
    replyPreview: result.text.slice(0, 60),
  };
}
