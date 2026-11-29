// Bolna places the real phone call and runs the conversation. Docs: https://www.bolna.ai/docs
import { config, requireKey } from './config.js';

const BASE = 'https://api.bolna.ai';

async function bolnaFetch(path, init = {}) {
  requireKey(config.bolna.apiKey, 'BOLNA_API_KEY');
  requireKey(config.bolna.agentId, 'BOLNA_AGENT_ID');
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.bolna.apiKey}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`Bolna ${path} failed: ${res.status} ${data.message ?? text.slice(0, 200)}`);
    err.status = 502;
    throw err;
  }
  return data;
}

/** Starts an outbound call. Returns Bolna's execution id. */
export async function startCall({ phone, userData }) {
  const body = {
    agent_id: config.bolna.agentId,
    recipient_phone_number: phone,
    user_data: userData,
  };
  if (config.bolna.fromNumber) body.from_phone_number = config.bolna.fromNumber;
  const data = await bolnaFetch('/call', { method: 'POST', body: JSON.stringify(body) });
  if (!data.execution_id) throw new Error('Bolna did not return an execution_id');
  return data.execution_id;
}

/** Cancels a call that is still queued or ringing (Bolna can't stop a connected call). */
export async function stopCall(executionId) {
  return bolnaFetch(`/call/${executionId}/stop`, { method: 'POST' });
}

/** Current state of a call: status, transcript, recording, etc. */
export async function getExecution(executionId) {
  return bolnaFetch(`/executions/${executionId}`);
}

/**
 * Turn-by-turn conversation from Bolna's debug bundle: [{ who: 'lakshmi' | 'vendor', text }].
 * Used during the call (live, if Bolna has it yet) and after it (always).
 */
export async function getConversation(executionId) {
  const data = await bolnaFetch(`/executions/${executionId}/debug?include=progression`);
  return (data.progression?.transcript ?? [])
    .filter((t) => t.kind === 'message' && t.text)
    .map((t) => ({ who: t.role === 'user' ? 'vendor' : 'lakshmi', text: String(t.text).trim() }));
}

// Bolna status -> what we show on the vendor card.
const UI_STATUS = {
  scheduled: 'ringing',
  prepared: 'ringing',
  queued: 'ringing',
  rescheduled: 'ringing',
  initiated: 'ringing',
  ringing: 'ringing',
  'in-progress': 'talking',
  'call-disconnected': 'wrapping_up',
  completed: 'completed',
  'no-answer': 'no_answer',
  busy: 'no_answer',
  failed: 'failed',
  canceled: 'failed',
  stopped: 'failed',
  error: 'failed',
  'balance-low': 'failed',
};

export function toUiStatus(bolnaStatus) {
  return UI_STATUS[bolnaStatus] ?? 'ringing';
}

export function isFinal(bolnaStatus) {
  return ['completed', 'no-answer', 'busy', 'failed', 'canceled', 'stopped', 'error', 'balance-low'].includes(bolnaStatus);
}
