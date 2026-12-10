import { env, envDiagnostics, SUPPORTED_GEMINI_MODELS } from '../config/env';
import {
  generateAIText,
  getGeminiKeyState,
  getGeminiStatus,
  isGeminiConfigured,
  isSupportedGeminiModel,
  sanitizeTextForAI,
  setGeminiExecutorForTesting,
  testGeminiConnectivity,
} from '../services/gemini.service';

async function runDiagnostic() {
  console.log('=== DevFlow AI — Google Gemini Connectivity Diagnostic ===');

  const status = getGeminiStatus();
  const rawEnvKey = process.env.GEMINI_API_KEY || '';
  const cleanKey = rawEnvKey.trim().replace(/^["']|["']$/g, '').trim();
  const keyLength = cleanKey.length;
  const googleApiKeyOverride = Boolean((process.env.GOOGLE_API_KEY || '').trim());

  console.log('1. Environment & Key Configuration (secrets redacted):');
  console.log(`   - backend/.env loaded:      ${envDiagnostics.envFileLoaded}`);
  console.log(`   - process.env key set:      ${Boolean(rawEnvKey.trim())}`);
  console.log(`   - GOOGLE_API_KEY override:  ${googleApiKeyOverride}`);
  console.log(`   - key status:               ${getGeminiKeyState()}`);
  console.log(`   - key length (chars):       ${keyLength}`);
  console.log(`   - whitespace-free / quote-free: ${!/\s/.test(cleanKey)} / ${!/["']/.test(cleanKey)}`);
  console.log(`   - isGeminiConfigured():     ${isGeminiConfigured()}`);
  console.log(`   - configured model:         ${status.model}`);
  console.log(`   - model supported:          ${isSupportedGeminiModel(env.GEMINI_MODEL)}`);
  console.log(`   - supported models:         ${SUPPORTED_GEMINI_MODELS.join(', ')}`);

  // Verify secret scrubbing never exposes keys in sanitized messages
  const sampleSecretText = 'Failed at https://generativelanguage.googleapis.com?key=AIzaSyDummySecretValue1234567890 with x-goog-api-key: AQ.AbDummySecretValue123456789012345';
  const scrubbed = sanitizeTextForAI(sampleSecretText);
  if (scrubbed.includes('DummySecretValue')) {
    throw new Error('Secret scrubber failed to redact sample API keys!');
  }
  console.log('2. Secret scrubbing check: PASS (sample API keys redacted)');

  // Verify clear error classification for invalid key, quota, unsupported model, and network failure
  const simulatedCases: Array<{
    name: string;
    err: any;
    expectedStatus: number;
    expectedText: string;
  }> = [
    {
      name: 'Invalid API key',
      err: Object.assign(new Error('API key not valid (ACCESS_TOKEN_TYPE_UNSUPPORTED) AIzaSyFakeKey123456789012345'), {
        status: 401,
      }),
      expectedStatus: 502,
      expectedText: 'authentication failed',
    },
    {
      name: 'Quota exceeded',
      err: Object.assign(new Error('RESOURCE_EXHAUSTED: quota exceeded'), { status: 429 }),
      expectedStatus: 429,
      expectedText: 'quota',
    },
    {
      name: 'Unsupported model',
      err: Object.assign(new Error('models/gemini-1.0-pro is not found for API version'), { status: 404 }),
      expectedStatus: 400,
      expectedText: 'unsupported',
    },
    {
      name: 'Network error',
      err: Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }),
      expectedStatus: 503,
      expectedText: 'Network error',
    },
  ];

  try {
    for (const tc of simulatedCases) {
      setGeminiExecutorForTesting(async () => {
        throw tc.err;
      });
      try {
        await generateAIText({ systemInstruction: 'test', prompt: 'test' });
        throw new Error(`Expected ${tc.name} case to throw`);
      } catch (mapped: any) {
        if (
          mapped?.statusCode !== tc.expectedStatus ||
          !String(mapped?.message || '').toLowerCase().includes(tc.expectedText.toLowerCase()) ||
          String(mapped?.message || '').includes('AIzaSyFakeKey')
        ) {
          throw new Error(`Error mapping mismatch for ${tc.name}: ${mapped?.statusCode} ${mapped?.message}`);
        }
      }
    }
  } finally {
    setGeminiExecutorForTesting(null);
  }
  console.log('3. Error classification checks (invalid key, quota, unsupported model, network): PASS');

  if (!status.configured) {
    console.error('4. Live Gemini connectivity test: SKIPPED (GEMINI_API_KEY is not configured)');
    process.exitCode = 1;
    return;
  }

  console.log('4. Running direct HTTP & @google/genai authentication check (x-goog-api-key, no Bearer header)...');
  try {
    const modelsRes = await fetch('https://generativelanguage.googleapis.com/v1/models', {
      method: 'GET',
      headers: { 'x-goog-api-key': cleanKey },
    });
    const modelsBody = await modelsRes.text();
    if (!modelsRes.ok) {
      console.error(`   Direct HTTP GET /v1/models: FAIL (HTTP ${modelsRes.status})`);
      console.error(`   - Redacted Google Response: ${sanitizeTextForAI(modelsBody).slice(0, 500)}`);
      process.exitCode = 1;
      return;
    }
    console.log(`   Direct HTTP GET /v1/models: PASS (HTTP ${modelsRes.status})`);

    const result = await testGeminiConnectivity();
    console.log('   Live @google/genai generateContent: PASS');
    console.log(`   - Model:        ${result.model}`);
    console.log(`   - Latency:      ${result.latencyMs} ms`);
    console.log(`   - Reply:        ${result.replyPreview}`);
  } catch (error: any) {
    console.error('   Live Gemini connectivity: FAIL');
    console.error(`   - HTTP Status:  ${error?.statusCode || 500}`);
    console.error(`   - Message:      ${sanitizeTextForAI(error?.message || 'Unknown error')}`);
    process.exitCode = 1;
  }
}

runDiagnostic().catch((err) => {
  console.error('Unexpected diagnostic error:', sanitizeTextForAI(err?.message || String(err)));
  process.exit(1);
});
