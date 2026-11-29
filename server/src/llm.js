// One place that talks to "an LLM" and always gets JSON back.
// Uses any OpenAI-style API if LLM_* is set, otherwise Sarvam's chat model.
import { config, KeyNotSetError } from './config.js';
import { chat as sarvamChat } from './sarvam.js';

async function openAiStyleChat(messages, { temperature, maxTokens }) {
  const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.llm.apiKey}` },
    body: JSON.stringify({ model: config.llm.model, messages, temperature, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`LLM failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export async function chatText(messages, opts = {}) {
  const options = { temperature: 0.2, maxTokens: 800, ...opts };
  if (config.llm.baseUrl && config.llm.apiKey && config.llm.model) return openAiStyleChat(messages, options);
  if (config.sarvam.apiKey) return sarvamChat(messages, options);
  throw new KeyNotSetError('SARVAM_API_KEY');
}

/** Pulls the first {...} object out of a model reply (handles ```json fences and chatter). */
export function extractJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '');
  const start = cleaned.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try {
        return JSON.parse(cleaned.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Ask for JSON; retry once with a reminder if the reply isn't valid JSON. */
export async function chatJson(system, user, opts = {}) {
  const messages = [
    { role: 'system', content: `${system}\n\nReply with ONLY one JSON object. No explanation.` },
    { role: 'user', content: user },
  ];
  const first = extractJson(await chatText(messages, opts));
  if (first) return first;
  messages.push({ role: 'user', content: 'That was not valid JSON. Reply with only the JSON object.' });
  const second = extractJson(await chatText(messages, opts));
  if (second) return second;
  throw new Error('LLM did not return JSON');
}
