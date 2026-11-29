// Reads every setting from environment variables. Every key is optional:
// the app must start and show its main screen with none of them set.

const env = (name, fallback = '') => (process.env[name] ?? fallback).trim();

const testVendorNumbers = env('TEST_VENDOR_NUMBERS')
  .split(',')
  .map((n) => n.trim())
  .filter(Boolean);

export const config = {
  port: Number(env('PORT', '3000')) || 3000,
  dataDir: env('DATA_DIR', new URL('../data', import.meta.url).pathname),

  sarvam: {
    apiKey: env('SARVAM_API_KEY'),
    sttModel: env('SARVAM_STT_MODEL', 'saaras:v4'),
    ttsModel: env('SARVAM_TTS_MODEL', 'bulbul:v3'),
    ttsSpeaker: env('SARVAM_TTS_SPEAKER', 'kavya'),
    chatModel: env('SARVAM_CHAT_MODEL', 'sarvam-105b'),
  },

  // Optional: any OpenAI-style chat API (Groq, OpenAI, etc). If not set, Sarvam's LLM is used.
  llm: {
    baseUrl: env('LLM_BASE_URL').replace(/\/$/, ''),
    apiKey: env('LLM_API_KEY'),
    model: env('LLM_MODEL'),
  },

  google: {
    apiKey: env('GOOGLE_MAPS_API_KEY'),
  },

  bolna: {
    apiKey: env('BOLNA_API_KEY'),
    agentId: env('BOLNA_AGENT_ID'),
    fromNumber: env('BOLNA_FROM_NUMBER'),
    pollMs: Number(env('BOLNA_POLL_MS', '3000')) || 3000,
    maxConcurrent: Math.max(1, Number(env('BOLNA_MAX_CONCURRENT', '2')) || 2),
  },

  calls: {
    vendorsPerRequest: 4,
    hardMaxPerRequest: 6,
    retryNoAnswerAfterMs: 20_000,
    windowStartHour: 9, // IST
    windowEndHour: 20, // IST, exclusive
  },

  testVendorNumbers,
  testMode: testVendorNumbers.length > 0,
};

export function hasLlm() {
  return Boolean((config.llm.baseUrl && config.llm.apiKey && config.llm.model) || config.sarvam.apiKey);
}

// What the UI needs to know to show "key not set" banners.
export function keyStatus() {
  return {
    keys: {
      sarvam: Boolean(config.sarvam.apiKey),
      llm: hasLlm(),
      google: Boolean(config.google.apiKey),
      bolna: Boolean(config.bolna.apiKey && config.bolna.agentId),
    },
    testMode: config.testMode,
    voiceReady: Boolean(config.sarvam.apiKey) && hasLlm(),
    callsReady: Boolean(config.google.apiKey && config.bolna.apiKey && config.bolna.agentId),
  };
}

export class KeyNotSetError extends Error {
  constructor(key) {
    super(`${key} is not set`);
    this.key = key;
    this.status = 503;
  }
}

export function requireKey(value, name) {
  if (!value) throw new KeyNotSetError(name);
}
