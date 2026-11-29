// All /api/* endpoints. Handlers stay thin: check input, call a module, return JSON.
import express from 'express';
import multer from 'multer';
import { config, keyStatus, requireKey } from './config.js';
import { subscribe } from './events.js';
import { createRequest, getRequest, publicRequest, findCallByExecution } from './store.js';
import { transcribe, speak } from './sarvam.js';
import { understand } from './understand.js';
import { reverseGeocode } from './places.js';
import { startRequest, stopRequest, bookVendor, applyExecution, callMoreVendors, nextVendor, finishEarly } from './callManager.js';
import { startSampleRun, sampleBooking } from './sample.js';
import { logEvent } from './log.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
export const api = express.Router();

// Wraps async handlers so thrown errors reach the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function loadRequest(req) {
  const request = getRequest(req.params.id);
  if (!request) throw Object.assign(new Error('Request not found'), { status: 404 });
  return request;
}

api.get('/status', (req, res) => res.json(keyStatus()));

// Voice in -> intent, slots and what to say back.
api.post(
  '/understand',
  upload.single('audio'),
  wrap(async (req, res) => {
    const started = Date.now();
    const state = JSON.parse(req.body.state ?? '{}');
    let transcript = (req.body.text ?? '').trim();
    const typed = Boolean(transcript) && !req.file;
    let language = state.language ?? 'en-IN';
    if (req.file) {
      const heard = await transcribe(req.file.buffer, req.file.mimetype);
      transcript = heard.transcript;
      const words = heard.transcript.split(/\s+/).filter(Boolean).length;
      const shortEnglish = heard.language === 'en-IN' && words <= 3 && state.language && state.language !== 'en-IN';
      if (heard.transcript && !shortEnglish) language = heard.language;
    } else {
      requireKey(config.sarvam.apiKey, 'SARVAM_API_KEY');
    }
    const result = await understand({
      transcript,
      language,
      stage: state.stage ?? 'home',
      slots: state.slots ?? {},
      options: state.options ?? [],
      duringPlayback: Boolean(state.duringPlayback),
    });
    logEvent('turn', {
      stage: state.stage ?? 'home',
      input: typed ? 'typed' : 'voice',
      duringPlayback: Boolean(state.duringPlayback),
      heard: result.transcript,
      language: result.language,
      intent: result.intent,
      missing: result.missing,
      slots: result.slots,
      reply: result.sayEnglish,
      ms: Date.now() - started,
    });
    res.json(result);
  }),
);

// Text -> spoken mp3 in the user's language.
api.post(
  '/speak',
  express.json(),
  wrap(async (req, res) => {
    const { text, language, pace } = req.body ?? {};
    if (!text) return res.status(400).json({ error: 'text is required' });
    const audio = await speak(String(text), language, Math.min(Math.max(Number(pace) || 1, 0.5), 2));
    res.set('Content-Type', 'audio/mpeg').send(audio);
  }),
);

api.get(
  '/area',
  wrap(async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: 'lat and lng are required' });
    res.json({ area: await reverseGeocode(lat, lng) });
  }),
);

api.post(
  '/requests',
  express.json(),
  wrap(async (req, res) => {
    const request = createRequest(req.body ?? {});
    res.status(201).json({ id: request.id });
  }),
);

api.get('/requests/:id', wrap(async (req, res) => res.json(publicRequest(loadRequest(req)))));

api.post(
  '/requests/:id/start',
  wrap(async (req, res) => {
    const request = loadRequest(req);
    if (request.status !== 'draft') return res.status(409).json({ error: `Request is already ${request.status}` });
    logEvent('calling', { request: request.id, mode: request.callMode, slots: request.slots });
    const result = await startRequest(request);
    res.status(result.ok ? 200 : 422).json(result);
  }),
);

api.get('/requests/:id/events', (req, res) => {
  if (!getRequest(req.params.id)) return res.status(404).end();
  subscribe(req.params.id, res);
});

api.post(
  '/requests/:id/stop',
  wrap(async (req, res) => {
    const request = loadRequest(req);
    if (request.sample) {
      request.status = 'stopped';
      return res.json({ ok: true, message: 'Stopped.' });
    }
    res.json({ ok: true, ...stopRequest(request) });
  }),
);

api.post(
  '/requests/:id/book',
  express.json(),
  wrap(async (req, res) => {
    const request = loadRequest(req);
    if (!['results', 'waiting'].includes(request.status)) return res.status(409).json({ error: 'Results are not ready yet' });
    const vendorId = req.body?.vendorId;
    if (request.sample) sampleBooking(request, vendorId);
    else await bookVendor(request, vendorId);
    res.json({ ok: true });
  }),
);

api.post(
  '/requests/:id/more',
  wrap(async (req, res) => {
    const request = loadRequest(req);
    if (request.status !== 'results') return res.status(409).json({ error: 'Results are not ready yet' });
    if (request.sample) return res.status(422).json({ ok: false, message: 'Not available in the sample run.' });
    const result = await callMoreVendors(request);
    res.status(result.ok ? 200 : 422).json(result);
  }),
);

api.post('/requests/:id/next', wrap(async (req, res) => {
  const result = nextVendor(loadRequest(req));
  res.status(result.ok ? 200 : 409).json(result);
}));

api.post('/requests/:id/finish', wrap(async (req, res) => {
  const result = finishEarly(loadRequest(req));
  res.status(result.ok ? 200 : 409).json(result);
}));

api.post('/sample', (req, res) => {
  const request = startSampleRun();
  res.status(201).json({ id: request.id, slots: request.slots });
});

// Optional: Bolna can POST call updates here when the app is deployed on a public URL.
api.post(
  '/webhooks/bolna',
  express.json({ limit: '2mb' }),
  wrap(async (req, res) => {
    const exec = req.body ?? {};
    const found = exec.id ? findCallByExecution(exec.id) : null;
    if (found) await applyExecution(found.request, found.call, exec);
    res.json({ ok: true });
  }),
);

// The phone reports things only it can see (mic denied, playback blocked, user tapped Stop...).
api.post('/log', express.json({ limit: '20kb' }), (req, res) => {
  const { type, ...data } = req.body ?? {};
  logEvent(`app:${String(type ?? 'event').slice(0, 40)}`, data);
  res.json({ ok: true });
});

// Errors -> JSON. Missing keys become a friendly "key not set".
// eslint-disable-next-line no-unused-vars
api.use((err, req, res, next) => {
  logEvent('error', { path: req.path, message: err.message, key: err.key });
  if (err.key) return res.status(503).json({ error: 'key_not_set', key: err.key, message: `${err.key} is not set` });
  console.error('[api]', err.message);
  res.status(err.status ?? 500).json({ error: err.message ?? 'Something went wrong' });
});
