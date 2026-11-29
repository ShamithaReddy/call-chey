// Sarvam AI: speech-to-text, text-to-speech and chat. Docs: https://docs.sarvam.ai
import { config, requireKey } from './config.js';

const BASE = 'https://api.sarvam.ai';
const TTS_LANGUAGES = new Set(['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN']);

async function sarvamFetch(path, init) {
  requireKey(config.sarvam.apiKey, 'SARVAM_API_KEY');
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'api-subscription-key': config.sarvam.apiKey, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Sarvam ${path} failed: ${res.status} ${body.slice(0, 300)}`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  return res;
}

/**
 * Audio (webm/ogg/wav, under ~30 s) -> { transcript, language }.
 * "codemix" mode keeps Telugu/Hindi + English mixed sentences intact.
 */
export async function transcribe(buffer, mimeType = 'audio/webm') {
  const form = new FormData();
  const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';
  form.append('file', new Blob([buffer], { type: mimeType.split(';')[0] }), `speech.${ext}`);
  form.append('model', config.sarvam.sttModel);
  form.append('mode', 'codemix');
  form.append('language_code', 'unknown');
  const res = await sarvamFetch('/speech-to-text', { method: 'POST', body: form });
  const data = await res.json();
  return {
    transcript: (data.transcript ?? '').trim(),
    language: normaliseLanguage(data.language_code),
    confidence: typeof data.language_probability === 'number' ? data.language_probability : null,
  };
}

/** Text -> mp3 Buffer, spoken in the given language. */
export async function speak(text, language = 'en-IN', pace = 1) {
  const res = await sarvamFetch('/text-to-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: text.slice(0, 2400),
      language_code: TTS_LANGUAGES.has(language) ? language : 'en-IN',
      model: config.sarvam.ttsModel,
      speaker: config.sarvam.ttsSpeaker,
      pace,
      output_audio_codec: 'mp3',
    }),
  });
  const data = await res.json();
  const b64 = data.audios?.[0];
  if (!b64) throw new Error('Sarvam TTS returned no audio');
  return Buffer.from(b64, 'base64');
}

/** OpenAI-style chat; returns the assistant's text. */
export async function chat(messages, { temperature = 0.2, maxTokens = 800 } = {}) {
  const res = await sarvamFetch('/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.sarvam.apiKey}` },
    // reasoning_effort: null turns off the model's long "thinking" step (about 0.3 s instead of several seconds).
    body: JSON.stringify({ model: config.sarvam.chatModel, messages, temperature, max_tokens: maxTokens, reasoning_effort: null }),
  });
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

// We only reply in Telugu, Hindi or English. Urdu speakers get Hindi (same spoken language, TTS support).
export function normaliseLanguage(code) {
  if (!code) return 'en-IN';
  if (code.startsWith('te')) return 'te-IN';
  if (code.startsWith('hi') || code.startsWith('ur')) return 'hi-IN';
  if (TTS_LANGUAGES.has(code)) return code;
  return 'en-IN';
}
