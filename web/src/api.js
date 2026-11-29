// Thin wrappers around the server API. Errors carry `key` when an API key is missing.

async function handle(res) {
  if (res.ok) return res.headers.get('content-type')?.includes('json') ? res.json() : res;
  let body = {};
  try {
    body = await res.json();
  } catch {
    /* not json */
  }
  const err = new Error(body.message ?? body.error ?? `Request failed (${res.status})`);
  err.key = body.key;
  err.status = res.status;
  throw err;
}

const postJson = (url, data) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data ?? {}) }).then(handle);

export const api = {
  status: () => fetch('/api/status').then(handle),

  understand(audioBlob, state, text) {
    const form = new FormData();
    if (audioBlob) form.append('audio', audioBlob, 'speech.webm');
    if (text) form.append('text', text);
    form.append('state', JSON.stringify(state));
    return fetch('/api/understand', { method: 'POST', body: form }).then(handle);
  },

  async speak(text, language, pace = 1) {
    const res = await fetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language, pace }),
    }).then(handle);
    return res.blob();
  },

  area: (lat, lng) => fetch(`/api/area?lat=${lat}&lng=${lng}`).then(handle),
  createRequest: (data) => postJson('/api/requests', data),
  start: (id) => postJson(`/api/requests/${id}/start`),
  stop: (id) => postJson(`/api/requests/${id}/stop`),
  book: (id, vendorId) => postJson(`/api/requests/${id}/book`, { vendorId }),
  more: (id) => postJson(`/api/requests/${id}/more`),
  next: (id) => postJson(`/api/requests/${id}/next`),
  finish: (id) => postJson(`/api/requests/${id}/finish`),
  sample: () => postJson('/api/sample'),
  /** Fire-and-forget: tells the server about things only the phone sees. */
  log: (type, data = {}) => postJson('/api/log', { type, ...data }).catch(() => {}),

  /** Live updates for one request. Returns a function that closes the stream. */
  events(id, handlers) {
    const source = new EventSource(`/api/requests/${id}/events`);
    for (const [event, fn] of Object.entries(handlers)) {
      source.addEventListener(event, (e) => fn(JSON.parse(e.data)));
    }
    return () => source.close();
  },
};
