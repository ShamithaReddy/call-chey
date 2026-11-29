// In-memory store. Round 2 runs one flow at a time, so no database is needed.
import crypto from 'node:crypto';
import { emptySlots, mergeSlots } from './slots.js';

const requests = new Map();

export function createRequest({ slots, location, language, sample = false, callMode = 'parallel' }) {
  const id = `req_${crypto.randomBytes(4).toString('hex')}`;
  const request = {
    id,
    createdAt: new Date().toISOString(),
    language: language ?? 'en-IN',
    slots: mergeSlots(emptySlots(), slots),
    location: location?.lat && location?.lng ? { lat: Number(location.lat), lng: Number(location.lng) } : null,
    status: 'draft', // draft | calling | results | booking | booked | stopped
    sample,
    callMode: callMode === 'sequential' ? 'sequential' : 'parallel', // all at once, or one by one with a check-in after each
    waiting: false,
    vendors: [],
    calls: [],
    results: null,
    booking: null,
  };
  requests.set(id, request);
  return request;
}

export function getRequest(id) {
  return requests.get(id) ?? null;
}

export function findCallByExecution(executionId) {
  for (const request of requests.values()) {
    const call = request.calls.find((c) => c.executionId === executionId);
    if (call) return { request, call };
  }
  return null;
}

/** What we send to the browser (no internal timers). */
export function publicRequest(r) {
  return {
    id: r.id,
    status: r.status,
    language: r.language,
    slots: r.slots,
    sample: r.sample,
    callMode: r.callMode,
    waiting: r.waiting,
    vendors: r.vendors,
    calls: r.calls.map(({ timer, ...c }) => c),
    results: r.results,
    booking: r.booking,
  };
}
