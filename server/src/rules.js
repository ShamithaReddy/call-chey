// Calling rules live in code, not in the AI prompt, so they can't be talked around.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const file = () => path.join(config.dataDir, 'calls-today.json');

function istNow(now = new Date()) {
  // IST is UTC+5:30 with no daylight saving.
  return new Date(now.getTime() + 330 * 60_000);
}

function todayKey(now) {
  return istNow(now).toISOString().slice(0, 10);
}

function load(now) {
  try {
    const data = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return data.date === todayKey(now) ? data : { date: todayKey(now), numbers: [] };
  } catch {
    return { date: todayKey(now), numbers: [] };
  }
}

function save(data) {
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(data));
  } catch (err) {
    console.warn('[rules] could not save calls-today.json:', err.message);
  }
}

export function withinCallingHours(now = new Date()) {
  const hour = istNow(now).getUTCHours();
  return hour >= config.calls.windowStartHour && hour < config.calls.windowEndHour;
}

export function calledToday(phone, now = new Date()) {
  return load(now).numbers.includes(phone);
}

export function markCalled(phone, now = new Date()) {
  const data = load(now);
  if (!data.numbers.includes(phone)) data.numbers.push(phone);
  save(data);
}

/**
 * Decide which vendors we may call and which number each call really goes to.
 * In test mode every call goes to a TEST_VENDOR_NUMBERS phone instead of the shop.
 * Returns { allowed: Vendor[] (with calledPhone), skipped: [{vendor, reason}], blockedReason }
 */
export function planCalls(vendors, { now = new Date(), limit = config.calls.vendorsPerRequest } = {}) {
  const max = Math.min(limit, config.calls.hardMaxPerRequest);

  if (config.testMode) {
    const allowed = vendors.slice(0, Math.min(max, config.testVendorNumbers.length)).map((v, i) => ({
      ...v,
      calledPhone: config.testVendorNumbers[i],
      testMode: true,
    }));
    return { allowed, skipped: [], blockedReason: null };
  }

  if (!withinCallingHours(now)) {
    return { allowed: [], skipped: [], blockedReason: 'We only call vendors between 9 am and 8 pm.' };
  }

  const allowed = [];
  const skipped = [];
  for (const v of vendors) {
    if (allowed.length >= max) break;
    if (calledToday(v.phone, now)) skipped.push({ vendor: v, reason: 'already called today' });
    else allowed.push({ ...v, calledPhone: v.phone, testMode: false });
  }
  return { allowed, skipped, blockedReason: allowed.length ? null : 'No vendors left to call today.' };
}
