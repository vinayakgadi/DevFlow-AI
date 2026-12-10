import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Resolve backend/.env reliably regardless of the current working directory
const candidateEnvPaths = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'backend/.env'),
];

const resolvedEnvPath = candidateEnvPaths.find((candidate) => fs.existsSync(candidate));
if (resolvedEnvPath) {
  dotenv.config({ path: resolvedEnvPath });
} else {
  dotenv.config();
}

export const envDiagnostics = {
  envFileLoaded: Boolean(resolvedEnvPath),
};

const stripSurroundingQuotes = (value: string): string =>
  value.trim().replace(/^["']|["']$/g, '').trim();

export const SUPPORTED_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
] as const;

const DEV_FALLBACK_JWT_ACCESS = 'devflow_super_secret_jwt_access_key_2026_xyz';
const DEV_FALLBACK_JWT_REFRESH = 'devflow_super_secret_jwt_refresh_key_2026_abc';
const DEV_FALLBACK_COOKIE = 'devflow_cookie_signing_secret_2026_def';

const envSchema = z.object({
  PORT: z.string().default('5000').transform((val) => parseInt(val, 10)),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  CLIENT_ORIGINS: z
    .string()
    .optional()
    .default('')
    .transform((v) => stripSurroundingQuotes(v)),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional(),
  TRUST_PROXY: z
    .string()
    .optional()
    .default('1')
    .transform((v) => parseInt(v, 10))
    .refine((n) => !Number.isNaN(n) && n >= 0 && n <= 10, {
      message: 'TRUST_PROXY must be between 0 and 10',
    }),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  SENTRY_DSN: z
    .string()
    .optional()
    .default('')
    .transform((v) => stripSurroundingQuotes(v)),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().default(DEV_FALLBACK_JWT_ACCESS),
  JWT_REFRESH_SECRET: z.string().default(DEV_FALLBACK_JWT_REFRESH),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECRET: z.string().default(DEV_FALLBACK_COOKIE),
  GEMINI_API_KEY: z
    .string()
    .optional()
    .default('')
    .transform((val) => stripSurroundingQuotes(val)),
  GEMINI_MODEL: z
    .string()
    .default('gemini-3.5-flash-lite')
    .transform((val) => stripSurroundingQuotes(val))
    .refine(
      (model) => (SUPPORTED_GEMINI_MODELS as readonly string[]).includes(model),
      {
        message: `GEMINI_MODEL must be one of the currently supported models: ${SUPPORTED_GEMINI_MODELS.join(', ')}`,
      }
    ),
  GEMINI_TIMEOUT_MS: z
    .string()
    .default('30000')
    .transform((val) => parseInt(val, 10))
    .refine((ms) => !Number.isNaN(ms) && ms >= 1000 && ms <= 120000, {
      message: 'GEMINI_TIMEOUT_MS must be between 1000 and 120000 ms',
    }),
  GITHUB_APP_ID: z.string().optional().default('').transform((v) => stripSurroundingQuotes(v)),
  GITHUB_APP_SLUG: z.string().optional().default('').transform((v) => stripSurroundingQuotes(v)),
  GITHUB_APP_PRIVATE_KEY: z.string().optional().default(''),
  GITHUB_CLIENT_ID: z.string().optional().default('').transform((v) => stripSurroundingQuotes(v)),
  GITHUB_CLIENT_SECRET: z.string().optional().default('').transform((v) => stripSurroundingQuotes(v)),
  GITHUB_WEBHOOK_SECRET: z.string().optional().default('').transform((v) => stripSurroundingQuotes(v)),
  GITHUB_TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
  GITHUB_API_URL: z
    .string()
    .default('https://api.github.com')
    .transform((v) => stripSurroundingQuotes(v).replace(/\/+$/, '')),
});

export function parseAllowedCorsOrigins(
  primaryOrigin: string,
  extraOriginsCsv = '',
  nodeEnv = 'development'
): string[] {
  const normalize = (origin: string) => origin.trim().replace(/\/+$/, '');
  const candidates = [
    ...primaryOrigin.split(',').map(normalize),
    ...extraOriginsCsv.split(',').map(normalize),
  ].filter(Boolean);

  if (nodeEnv !== 'production') {
    candidates.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }

  return Array.from(new Set(candidates));
}

export function validateProductionSecrets(config: {
  NODE_ENV: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  COOKIE_SECRET: string;
}): string[] {
  if (config.NODE_ENV !== 'production') {
    return [];
  }

  const errors: string[] = [];
  const checks: Array<{ key: string; value: string; fallback: string }> = [
    { key: 'JWT_ACCESS_SECRET', value: config.JWT_ACCESS_SECRET, fallback: DEV_FALLBACK_JWT_ACCESS },
    { key: 'JWT_REFRESH_SECRET', value: config.JWT_REFRESH_SECRET, fallback: DEV_FALLBACK_JWT_REFRESH },
    { key: 'COOKIE_SECRET', value: config.COOKIE_SECRET, fallback: DEV_FALLBACK_COOKIE },
  ];

  for (const item of checks) {
    if (!item.value || item.value === item.fallback || item.value.length < 32) {
      errors.push(`${item.key} must be a strong non-default secret (>= 32 chars) in production`);
    }
  }

  return errors;
}

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid environment variables configuration:', parsedEnv.error.format());
  process.exit(1);
}

const prodSecretErrors = validateProductionSecrets(parsedEnv.data);
if (prodSecretErrors.length > 0) {
  console.error('❌ Production security configuration failed:', prodSecretErrors.join('; '));
  process.exit(1);
}

export const env = parsedEnv.data;
