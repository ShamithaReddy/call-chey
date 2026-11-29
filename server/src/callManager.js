// Runs the real calls: finds vendors, starts up to 4 Bolna calls in parallel,
// polls each one, retries a no-answer once, reads the quote from each transcript,
// and announces the ranked results. Every step is pushed to the phone over SSE.
import { config } from './config.js';
import { startCall, stopCall, getExecution, getConversation, toUiStatus, isFinal } from './bolna.js';
import { emit } from './events.js';
import { extractQuote } from './extract.js';
import { searchVendors } from './places.js';
import { findAmounts } from './numbers.js';
import { rankResults, priceText } from './rank.js';
import { planCalls, markCalled } from './rules.js';
import { requirementText, searchQuery } from './slots.js';
import { translate } from './understand.js';
import { logEvent } from './log.js';

const OUTCOME_TO_UI = {
  bad_line: 'bad_line',
  no_response: 'no_answer',
  quoted: 'quoted',
  needs_user: 'needs_you',
  no_fixed_price: 'no_price',
  unavailable: 'unavailable',
  declined: 'declined',
  alt_offer: 'alt_offer',
  confirmed: 'confirmed',
  not_confirmed: 'not_confirmed',
};

function userDataFor(request, vendor, mode, agreedPrice = '') {
  const s = request.slots;
  const budget = s.budget ? String(s.budget) : 'not fixed';
  // Sent under both names: our prompt uses {when}/{budget}, Bolna's generated prompt uses {date_time}/{customer_budget}.
  return {
    mode,
    vendor_name: vendor.name,
    requirement: requirementText(s),
    when: s.when ?? '',
    date_time: s.when ?? '',
    area: s.area ?? '',
    budget,
    customer_budget: budget,
    language_hint: process.env.CALL_START_LANGUAGE || 'Telugu',
    agreed_price: agreedPrice ? String(agreedPrice) : '',
  };
}

function publicCall(call) {
  const { timer, pollErrors, live, loggedStatus, ...rest } = call;
  return rest;
}

function emitCall(request, call) {
  if (call.loggedStatus !== call.uiStatus) {
    call.loggedStatus = call.uiStatus;
    const vendor = request.vendors.find((v) => v.id === call.vendorId);
    logEvent('call', { request: request.id, vendor: vendor?.name, mode: call.mode, status: call.uiStatus, attempt: call.attempts, error: call.error });
  }
  emit(request.id, 'call', publicCall(call));
}

// Bolna accounts have a concurrency limit (2 on a starter account), so calls wait for a free line.
function activeCalls(request) {
  return request.calls.filter((c) => c.live).length;
}

function pump(request) {
  if (request.status === 'stopped' || request.waiting) return;
  const limit = request.callMode === 'sequential' ? 1 : config.bolna.maxConcurrent;
  for (const call of request.calls) {
    if (activeCalls(request) >= limit) break;
    if (call.queued) {
      call.queued = false;
      placeCall(request, call);
    }
  }
}

function enqueue(request, call) {
  call.queued = true;
  call.uiStatus = 'queued';
  emitCall(request, call);
  pump(request);
}

async function placeCall(request, call) {
  if (request.status === 'stopped') return;
  const vendor = request.vendors.find((v) => v.id === call.vendorId);
  call.live = true;
  call.attempts += 1;
  call.uiStatus = 'ringing';
  call.done = false;
  emitCall(request, call);
  try {
    call.executionId = await startCall({
      phone: vendor.calledPhone,
      userData: userDataFor(request, vendor, call.mode, call.agreedPrice),
    });
    if (!vendor.testMode) markCalled(vendor.phone);
    schedulePoll(request, call);
  } catch (err) {
    console.error('[calls] start failed:', err.message);
    finishCall(request, call, 'failed', friendlyCallError(err.message));
  }
}

function friendlyCallError(message = '') {
  if (/verified phone numbers/i.test(message)) return 'Bolna trial account: this phone number is not verified in Bolna yet.';
  if (/balance|wallet/i.test(message)) return 'Bolna wallet balance is low.';
  if (/concurren/i.test(message)) return 'Too many calls at once for this Bolna account.';
  return 'Could not place this call.';
}

function schedulePoll(request, call) {
  call.timer = setTimeout(() => poll(request, call), config.bolna.pollMs);
}

async function poll(request, call) {
  if (call.done || request.status === 'stopped') return;
  try {
    const exec = await getExecution(call.executionId);
    call.pollErrors = 0;
    await applyExecution(request, call, exec);
  } catch (err) {
    call.pollErrors = (call.pollErrors ?? 0) + 1;
    console.warn('[calls] poll failed:', err.message);
    if (call.pollErrors >= 6) return finishCall(request, call, 'failed', 'Lost track of this call');
  }
  if (!call.done) schedulePoll(request, call);
}

/** Used by polling and by the optional Bolna webhook. Safe to call twice. */
export async function applyExecution(request, call, exec) {
  if (call.done || !exec?.status) return;
  const changed = exec.status !== call.bolnaStatus || (exec.transcript ?? '') !== call.transcript;
  call.bolnaStatus = exec.status;
  if (exec.transcript) call.transcript = exec.transcript;
  call.recordingUrl = exec.telephony_data?.recording_url ?? call.recordingUrl ?? null;
  call.durationSec = exec.conversation_duration ?? call.durationSec ?? 0;

  if (!isFinal(exec.status)) {
    call.uiStatus = toUiStatus(exec.status);
    if (call.uiStatus === 'talking' && !call.connectedAt) call.connectedAt = new Date().toISOString();
    const grew = call.uiStatus === 'talking' ? await refreshConversation(call) : false;
    call.snippet = lastVendorLine(call.transcript) ?? call.snippet;
    if (changed || grew) emitCall(request, call);
    return;
  }

  call.done = true; // claim it so a parallel webhook doesn't process it again
  const ui = toUiStatus(exec.status);
  if (ui === 'no_answer' && call.mode === 'quote' && call.attempts < 2 && request.status === 'calling') {
    call.uiStatus = 'retrying';
    call.live = false;
    emitCall(request, call);
    pump(request);
    call.timer = setTimeout(() => enqueue(request, call), config.calls.retryNoAnswerAfterMs);
    return;
  }
  if (ui !== 'completed') {
    const reason = exec.status === 'balance-low' ? 'Bolna wallet balance is low' : null;
    return finishCall(request, call, ui, reason);
  }

  call.uiStatus = 'reading';
  await refreshConversation(call);
  emitCall(request, call);
  if (looksLikeEcho(call.lines)) {
    call.quote = { outcome: 'bad_line', totalPrice: null, includes: [], excludes: [], catch: 'Line was echoing (speakerphone?)', altOffer: null };
    logEvent('echo_detected', { request: request.id, vendor: request.vendors.find((v) => v.id === call.vendorId)?.name });
    return finishCall(request, call, 'bad_line', 'The line was echoing, so no real answer came through.');
  }
  try {
    call.quote = await extractQuote({
      transcript: call.transcript,
      requirement: requirementText(request.slots),
      budget: request.slots.budget,
      mode: call.mode,
    });
    if (call.quote.outcome === 'no_response' && call.mode === 'quote' && call.attempts < 2 && request.status === 'calling') {
      call.uiStatus = 'retrying';
      call.live = false;
      emitCall(request, call);
      pump(request);
      call.timer = setTimeout(() => enqueue(request, call), config.calls.retryNoAnswerAfterMs);
      return;
    }
    finishCall(request, call, OUTCOME_TO_UI[call.quote.outcome] ?? 'no_price');
  } catch (err) {
    console.error('[calls] extract failed:', err.message);
    finishCall(request, call, 'no_price', 'Could not read the price from this call');
  }
}

function words(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Echo check: on a speakerphone (or two test phones side by side) Lakshmi hears her own voice
 * and the "vendor" lines are copies of what she just said. If most vendor lines are, it's a bad line.
 */
export function looksLikeEcho(lines = []) {
  const vendorLines = lines.filter((l) => l.who === 'vendor');
  if (vendorLines.length < 2) return false;
  let echoes = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].who !== 'vendor') continue;
    const prev = lines.slice(0, i).reverse().find((l) => l.who === 'lakshmi');
    if (!prev) continue;
    const said = new Set(words(prev.text));
    const heard = words(lines[i].text);
    if (heard.length && heard.filter((w) => said.has(w)).length / heard.length >= 0.6) echoes += 1;
  }
  return echoes / vendorLines.length >= 0.6;
}

/** Pulls the latest turns; returns true if there is something new to show. */
async function refreshConversation(call) {
  try {
    const lines = await getConversation(call.executionId);
    if (lines.length <= (call.lines?.length ?? 0)) return false;
    call.lines = lines;
    const vendorSaid = lines.filter((l) => l.who === 'vendor').map((l) => l.text).join(' ');
    const amounts = findAmounts(vendorSaid).filter((n) => n >= 500);
    if (amounts.length) call.livePrice = amounts[amounts.length - 1]; // the latest number the vendor said
    const last = lines[lines.length - 1];
    call.snippet = `${last.who === 'vendor' ? 'Vendor' : 'Lakshmi'}: ${last.text}`.slice(0, 140);
    return true;
  } catch {
    return false; // live turns are a bonus; never break the call over them
  }
}

function lastVendorLine(transcript) {
  const lines = (transcript ?? '').split('\n').filter((l) => l.startsWith('user:'));
  return lines.length ? lines[lines.length - 1].replace(/^user:\s*/, '').slice(0, 120) : null;
}

function finishCall(request, call, uiStatus, error = null) {
  call.done = true;
  call.live = false;
  call.queued = false;
  call.uiStatus = uiStatus;
  if (error) call.error = error;
  clearTimeout(call.timer);
  emitCall(request, call);
  if (call.mode !== 'quote') return finishBooking(request, call);
  const stillToCall = request.calls.some((c) => c.mode === 'quote' && c.queued);
  if (request.callMode === 'sequential' && stillToCall && request.status === 'calling') return checkIn(request, call);
  pump(request);
  checkAllDone(request);
}

/** One-by-one mode: after each call, tell the user what this vendor said and wait for "book" or "next". */
async function checkIn(request, call) {
  request.waiting = true;
  request.status = 'waiting';
  const vendor = request.vendors.find((v) => v.id === call.vendorId);
  const quoteCalls = request.calls.filter((c) => c.mode === 'quote');
  const done = quoteCalls.filter((c) => c.done && !c.queued).length;
  const quoted = call.quote?.outcome === 'quoted' && call.quote.totalPrice;
  const what = quoted
    ? `${vendor.name} quoted ${priceText(call.quote)}${call.quote.catch ? `, but ${call.quote.catch}` : ''}.`
    : `${vendor.name} did not give a price.`;
  const english = `${what} ${quoted ? 'Should I book them, or call the next vendor?' : 'Should I call the next vendor?'}`;
  const say = await translate(english, request.language).catch(() => english);
  request.step = {
    last: { vendor, quote: call.quote, uiStatus: call.uiStatus, priceText: priceText(call.quote), lines: call.lines ?? [] },
    canBook: Boolean(quoted),
    done,
    total: quoteCalls.length,
    say,
    sayEnglish: english,
  };
  logEvent('check_in', { request: request.id, vendor: vendor.name, quoted: Boolean(quoted), done, total: quoteCalls.length });
  emit(request.id, 'step', request.step);
}

export function nextVendor(request) {
  if (request.status !== 'waiting') return { ok: false, message: 'Not waiting for you right now.' };
  request.waiting = false;
  request.status = 'calling';
  request.step = null;
  emit(request.id, 'status', { status: 'calling', message: 'Calling the next vendor' });
  pump(request);
  return { ok: true };
}

/** "Show me all": skip the vendors not called yet and summarise what we have. */
export function finishEarly(request) {
  if (request.status !== 'waiting') return { ok: false, message: 'Not waiting for you right now.' };
  for (const c of request.calls) {
    if (c.mode === 'quote' && c.queued) {
      c.queued = false;
      c.done = true;
      c.uiStatus = 'skipped';
      emitCall(request, c);
    }
  }
  request.waiting = false;
  request.status = 'calling';
  request.step = null;
  checkAllDone(request);
  return { ok: true };
}

async function checkAllDone(request) {
  const quoteCalls = request.calls.filter((c) => c.mode === 'quote');
  if (request.status !== 'calling' || !quoteCalls.every((c) => c.done && !c.queued && c.uiStatus !== 'retrying')) return;
  const entries = quoteCalls.filter((c) => c.uiStatus !== 'skipped').map((c) => ({
    vendor: request.vendors.find((v) => v.id === c.vendorId),
    quote: c.quote,
    uiStatus: c.uiStatus,
    lines: c.lines ?? [],
    durationSec: c.durationSec ?? 0,
  }));
  const { ranked, alternatives, others, summary } = rankResults(entries, request.slots.budget);
  const say = await translate(summary, request.language).catch(() => summary);
  request.results = {
    ranked: ranked.map((e) => ({ ...e, priceText: priceText(e.quote) })),
    alternatives,
    others,
    say,
    sayEnglish: summary,
  };
  request.status = 'results';
  logEvent('results', {
    request: request.id,
    quotes: quoteCalls.map((c) => ({ vendor: request.vendors.find((v) => v.id === c.vendorId)?.name, status: c.uiStatus, quote: c.quote })),
    summary: summary,
  });
  emit(request.id, 'results', request.results);
}

export async function startRequest(request) {
  request.status = 'calling';
  emit(request.id, 'status', { status: 'calling', message: 'Finding vendors near you' });
  try {
    const found = await searchVendors(searchQuery(request.slots), {
      location: request.location,
      limit: config.calls.hardMaxPerRequest,
      fallbackQuery: searchQuery(request.slots, { simple: true }),
    });
    const plan = planCalls(found);
    if (plan.blockedReason || !plan.allowed.length) {
      request.status = 'draft';
      const message = plan.blockedReason ?? 'No vendors with a phone number found nearby.';
      emit(request.id, 'failed', { message });
      return { ok: false, message };
    }
    request.vendors = plan.allowed;
    request.calls = plan.allowed.map((v) => ({
      vendorId: v.id,
      mode: 'quote',
      attempts: 0,
      uiStatus: 'ringing',
      transcript: '',
      quote: null,
      done: false,
    }));
    emit(request.id, 'vendors', { vendors: request.vendors, testMode: config.testMode });
    // Start as many calls at once as the Bolna account allows; the rest wait for a free line.
    request.calls.forEach((call) => {
      call.queued = true;
      call.uiStatus = 'queued';
    });
    pump(request);
    return { ok: true, vendors: request.vendors };
  } catch (err) {
    request.status = 'draft';
    emit(request.id, 'failed', { message: err.message, key: err.key });
    throw err;
  }
}

export function stopRequest(request) {
  request.status = 'stopped';
  let connected = 0;
  for (const call of request.calls) {
    clearTimeout(call.timer);
    if (call.executionId && !call.done) {
      // Bolna can cancel a call that hasn't connected yet; a connected call finishes on its own.
      if (['ringing', 'queued'].includes(call.uiStatus)) stopCall(call.executionId).catch(() => {});
      else connected += 1;
    }
  }
  const message = connected
    ? `Stopped. ${connected} call${connected > 1 ? 's are' : ' is'} already connected and will end on its own within 2 minutes.`
    : 'Stopped. No more calls will be made.';
  logEvent('stopped', { request: request.id, connected });
  emit(request.id, 'stopped', { message });
  return { message };
}

export async function bookVendor(request, vendorId) {
  const fromStep = request.step?.last?.vendor?.id === vendorId ? request.step.last : null;
  const entry = request.results?.ranked.find((e) => e.vendor.id === vendorId)
    ?? request.results?.alternatives.find((e) => e.vendor.id === vendorId)
    ?? fromStep;
  if (fromStep) {
    // Booking straight from a check-in: the other vendors won't be called.
    for (const c of request.calls) if (c.mode === 'quote' && c.queued) Object.assign(c, { queued: false, done: true, uiStatus: 'skipped' });
    request.waiting = false;
    request.step = null;
  }
  if (!entry) throw Object.assign(new Error('That vendor is not in the results'), { status: 400 });
  request.status = 'booking';
  const call = {
    vendorId,
    mode: 'confirm',
    agreedPrice: entry.quote.totalPrice,
    attempts: 0,
    uiStatus: 'ringing',
    transcript: '',
    quote: null,
    done: false,
  };
  request.calls.push(call);
  request.booking = { vendor: entry.vendor, price: entry.quote.totalPrice, status: 'calling' };
  emit(request.id, 'booking', request.booking);
  enqueue(request, call);
}

async function finishBooking(request, call) {
  const confirmed = call.uiStatus === 'confirmed';
  request.booking.status = confirmed ? 'confirmed' : 'not_confirmed';
  request.booking.note = call.quote?.catch ?? call.error ?? null;
  const english = confirmed
    ? `Booked. ${request.booking.vendor.name} confirmed ${priceText({ totalPrice: request.booking.price })}. I've put their number on screen.`
    : `${request.booking.vendor.name} did not confirm. You can call them directly, or pick another vendor.`;
  request.booking.say = await translate(english, request.language).catch(() => english);
  request.booking.sayEnglish = english;
  request.status = confirmed ? 'booked' : 'results';
  emit(request.id, 'booking', request.booking);
}

/** "Try 3 more": search again, skip vendors already called, and add up to 3 new calls. */
export async function callMoreVendors(request) {
  const already = new Set(request.vendors.map((v) => v.placeId));
  const room = Math.min(3, config.calls.hardMaxPerRequest - request.vendors.length);
  if (room <= 0) return { ok: false, message: 'Already called the maximum number of vendors for this request.' };
  const found = await searchVendors(searchQuery(request.slots), {
    location: request.location,
    limit: 10,
    fallbackQuery: searchQuery(request.slots, { simple: true }),
  });
  const fresh = found.filter((v) => !already.has(v.placeId));
  const plan = planCalls(fresh, { limit: room });
  if (plan.blockedReason || !plan.allowed.length) {
    return { ok: false, message: plan.blockedReason ?? 'No more vendors with a phone number nearby.' };
  }
  request.status = 'calling';
  request.results = null;
  request.vendors.push(...plan.allowed);
  for (const v of plan.allowed) {
    request.calls.push({ vendorId: v.id, mode: 'quote', attempts: 0, uiStatus: 'queued', queued: true, transcript: '', quote: null, done: false });
  }
  logEvent('calling_more', { request: request.id, added: plan.allowed.map((v) => v.name) });
  emit(request.id, 'vendors', { vendors: request.vendors, testMode: config.testMode });
  pump(request);
  return { ok: true, added: plan.allowed.length };
}
