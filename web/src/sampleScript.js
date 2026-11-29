// A clickable sample run: every state of the app as a "frame". Nothing moves on its own.
// The user taps inside the phone (mic, Yes start calling, Book this...) or presses Next step
// for things that happen on the vendor's side (picking up, quoting).
// All data here is example data and the UI labels it as such.

const SLOTS = {
  service: 'tent and catering',
  category: 'catering',
  when: 'tomorrow evening, ready by 6 pm',
  area: 'Kukatpally',
  headcount: 50,
  food: 'veg',
  budget: 40000,
  noBudget: false,
};

const HEARD = 'Repu sayantram Kukatpally lo 50 mandiki tent and veg catering kavali, budget 40 thousand lopu.';

const V = [
  { id: 'v1', name: 'Sri Sai Tent House', address: 'KPHB Colony, Kukatpally', rating: 4.3, ratingCount: 212, distanceKm: 1.2, phone: '+910000000001', calledPhone: '+910000000001' },
  { id: 'v2', name: 'Laxmi Decorators & Caterers', address: 'Allwyn Colony, Kukatpally', rating: 4.1, ratingCount: 98, distanceKm: 2.4, phone: '+910000000002', calledPhone: '+910000000002' },
  { id: 'v3', name: 'Ganesh Tent & Light', address: 'Balanagar Main Rd, Kukatpally', rating: 4.0, ratingCount: 51, distanceKm: 3.1, phone: '+910000000003', calledPhone: '+910000000003' },
  { id: 'v4', name: 'Balaji Function Services', address: 'Moosapet, Kukatpally', rating: 3.8, ratingCount: 40, distanceKm: 4.0, phone: '+910000000004', calledPhone: '+910000000004' },
];

const LINES = {
  v1: [
    { who: 'lakshmi', text: 'Namaskaram, I am Lakshmi, an assistant calling for a customer. Repu sayantram Kukatpally lo 50 mandiki tent and veg catering kavali. Total entha avutundi?' },
    { who: 'vendor', text: 'Avunu, untundi. Plate ki 550, tent 8,000.' },
    { who: 'lakshmi', text: 'So 50 plates at 550 plus tent 8,000 is 35,500 total. Is that including transport and GST?' },
    { who: 'vendor', text: 'Transport included. Mee kosam 32,000 lo chestham, 6 ki set chestham.' },
  ],
  v2: [
    { who: 'lakshmi', text: 'Namaste, main Lakshmi, ek customer ki taraf se. Kal shaam 50 logon ke liye tent aur veg catering chahiye. Total kitna hoga?' },
    { who: 'vendor', text: 'Haan ji, kal shaam available hai. Transport ke saath 35,500 total.' },
  ],
  v3: [
    { who: 'lakshmi', text: 'Namaskaram, repu sayantram 50 mandiki tent and catering kavali. Available aa?' },
    { who: 'vendor', text: '50 kudaradu, 40 mandiki aithe 28,000 lo chestham.' },
  ],
  v4: [
    { who: 'lakshmi', text: 'Namaskaram, repu sayantram Kukatpally lo tent and catering kavali. Price cheppagalara?' },
    { who: 'vendor', text: 'Vachi chudandi, phone lo cheppalemu.' },
  ],
};

const Q = {
  v1: { outcome: 'quoted', totalPrice: 32000, includes: ['tent', 'plates', 'transport'], excludes: [], catch: 'setup only by 6 pm', altOffer: null },
  v2: { outcome: 'quoted', totalPrice: 35500, includes: ['tent', 'catering', 'transport'], excludes: [], catch: null, altOffer: null },
  v3: { outcome: 'alt_offer', totalPrice: 28000, includes: ['tent'], excludes: ['GST'], catch: null, altOffer: 'only for 40 people' },
  v4: { outcome: 'no_fixed_price', totalPrice: null, includes: [], excludes: [], catch: 'said come and see the place', altOffer: null },
};

const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
const priceText = (q) => (q?.totalPrice ? `₹${q.totalPrice.toLocaleString('en-IN')}${q.excludes?.length ? ` plus ${q.excludes.join(' and ')}` : ''}` : 'no fixed price');

/** A call in a given state; `n` = how many conversation lines have happened so far. */
function call(id, uiStatus, n = 0, extra = {}) {
  const lines = LINES[id].slice(0, n);
  const vendorSaid = lines.filter((l) => l.who === 'vendor').map((l) => l.text).join(' ');
  // Only whole-job totals count as "price heard" (not the tent part of a per-plate quote).
  const prices = (vendorSaid.match(/\d{1,2},\d{3}/g) ?? []).map((p) => Number(p.replace(',', ''))).filter((n) => n >= 10000);
  const done = ['quoted', 'alt_offer', 'no_price', 'no_answer', 'skipped', 'confirmed'].includes(uiStatus);
  return {
    vendorId: id,
    mode: 'quote',
    uiStatus,
    attempts: 1,
    lines,
    livePrice: prices.length ? prices[prices.length - 1] : null,
    connectedAt: uiStatus === 'talking' ? ago(12 + n * 9) : null,
    quote: done && Q[id] && uiStatus !== 'skipped' && uiStatus !== 'no_answer' ? Q[id] : null,
    done,
    ...extra,
  };
}

const entry = (id) => ({ vendor: V.find((v) => v.id === id), quote: Q[id], uiStatus: Q[id].outcome === 'quoted' ? 'quoted' : Q[id].outcome, lines: LINES[id], durationSec: 40, priceText: priceText(Q[id]) });

function results(ids, { skipped = [] } = {}) {
  const ranked = ids.filter((id) => Q[id].outcome === 'quoted').map(entry).sort((a, b) => a.quote.totalPrice - b.quote.totalPrice);
  const alternatives = ids.filter((id) => Q[id].outcome === 'alt_offer').map(entry);
  const others = ids.filter((id) => !['quoted', 'alt_offer'].includes(Q[id].outcome)).map((id) => ({ ...entry(id), uiStatus: 'no_price' }));
  const top = ranked[0];
  const say = `${ranked.length} of ${ids.length} vendors gave a price. Cheapest is ${top.vendor.name} at ${top.priceText}, including tent and plates, but ${top.quote.catch}. Which one should I book?`;
  return { ranked, alternatives, others, say, sayEnglish: say, skipped };
}

const base = {
  slots: {},
  missing: [],
  heard: '',
  say: '',
  vendors: [],
  calls: [],
  results: null,
  step: null,
  booking: null,
  chosenId: null,
  toast: null,
  callMessage: '',
  turns: [],
};

const ASK = {
  id: 'ask', focus: 'mic',
  label: 'Ask',
  stage: 'home',
  name: 'Ask',
  note: 'The user taps the mic and says what they need, in Telugu, Hindi, English or a mix.',
  tip: 'Tap the mic in the phone (or the Tent & catering tile).',
  on: { mic: 'confirm-request' },
};

const CONFIRM_REQUEST = {
  id: 'confirm-request', focus: 'start',
  label: 'Confirm',
  stage: 'readback',
  name: 'Confirm what was heard',
  note: 'The app read back what it understood as chips. Anything missing would be asked one question at a time.',
  tip: 'Pick a calling mode, then tap “Yes, start calling”.',
  slots: SLOTS,
  heard: HEARD,
  say: 'Tent and veg catering for 50 people, tomorrow evening, Kukatpally, under ₹40,000. Shall I start calling?',
  turns: [{ heard: HEARD, intent: 'new_request', language: 'te-IN' }],
  on: { start: 'ringing' },
};

/** All at once: four vendors in parallel, one summary at the end. */
function parallelFrames() {
  const calling = { stage: 'calling', slots: SLOTS, heard: HEARD, vendors: V, turns: CONFIRM_REQUEST.turns, callMessage: 'Calling 4 vendors' };
  const res = results(['v1', 'v2', 'v3', 'v4']);
  return [
    ASK,
    CONFIRM_REQUEST,
    {
      ...calling, id: 'ringing', focus: 'next', label: 'Ringing', name: 'Finding and calling vendors',
      note: 'Four real nearby vendors from Google Maps, called at the same time. Each card shows its progress.',
      tip: 'Press Next step to see who picks up.',
      calls: [call('v1', 'ringing'), call('v2', 'ringing'), call('v3', 'ringing'), call('v4', 'ringing')],
    },
    {
      ...calling, id: 'on-call', focus: 'next', label: 'On call', name: 'Lakshmi is on the calls',
      note: 'Lakshmi introduces herself as an assistant, explains the need and asks for the total price, in the vendor’s language.',
      tip: 'Press Next step for the quotes to come in.',
      toast: { title: 'Sri Sai Tent House picked up', body: 'Lakshmi is asking for the price.' },
      calls: [call('v1', 'talking', 2), call('v2', 'talking', 1), call('v3', 'ringing'), call('v4', 'retrying')],
    },
    {
      ...calling, id: 'quotes-in', focus: 'next', label: 'Quotes in', name: 'Quotes coming in',
      note: 'Per-plate prices are turned into a total, extra charges are checked, and she bargains once if it’s over budget.',
      tip: 'Press Next step to see all quotes side by side.',
      toast: { title: 'Quote from Sri Sai Tent House', body: '₹32,000 · setup only by 6 pm' },
      calls: [call('v1', 'quoted', 4), call('v2', 'talking', 2), call('v3', 'alt_offer', 2), call('v4', 'talking', 1)],
    },
    {
      ...calling, id: 'quotes', focus: 'book-first', label: 'Quotes', stage: 'results', name: 'Quotes side by side',
      note: 'Cheapest within budget first. A smaller package and a “come and see” are kept apart so they can’t be mistaken for the best price.',
      tip: 'Tap “Book this” on Sri Sai Tent House (or say “book the first one”).',
      toast: { title: 'All calls done', body: '2 quotes ready to compare' },
      calls: [call('v1', 'quoted', 4), call('v2', 'quoted', 2), call('v3', 'alt_offer', 2), call('v4', 'no_price', 2)],
      results: res, say: res.say,
      on: { choose: 'book' },
    },
    ...bookingFrames(calling, res, [call('v1', 'quoted', 4), call('v2', 'quoted', 2), call('v3', 'alt_offer', 2), call('v4', 'no_price', 2)]),
  ];
}

/** One by one: call a vendor, tell the user, wait for "book", "next" or "show all". */
function sequentialFrames() {
  const calling = { stage: 'calling', slots: SLOTS, heard: HEARD, vendors: V, turns: CONFIRM_REQUEST.turns, callMessage: 'Calling vendors one by one' };
  const q = (st) => [st[0], st[1], st[2] ?? call('v3', 'queued'), st[3] ?? call('v4', 'queued')];
  const step = (id, done) => ({
    last: { vendor: V.find((v) => v.id === id), quote: Q[id], uiStatus: 'quoted', priceText: priceText(Q[id]), lines: LINES[id] },
    canBook: true, done, total: 4,
    say: `${V.find((v) => v.id === id).name} quoted ${priceText(Q[id])}${Q[id].catch ? `, but ${Q[id].catch}` : ''}. Should I book them, or call the next vendor?`,
  });
  const res = results(['v1', 'v2'], { skipped: ['v3', 'v4'] });
  const finalCalls = [call('v1', 'quoted', 4), call('v2', 'quoted', 2), call('v3', 'skipped'), call('v4', 'skipped')];
  return [
    ASK,
    { ...CONFIRM_REQUEST, tip: 'Make sure “One by one” is picked, then tap “Yes, start calling”.' },
    {
      ...calling, id: 'ringing', focus: 'next', label: 'Call 1', name: 'Calling the first vendor',
      note: 'Only one call at a time. The others wait until the user decides.',
      tip: 'Press Next step: the vendor picks up.',
      calls: q([call('v1', 'ringing'), call('v2', 'queued')]),
    },
    {
      ...calling, id: 'on-call', focus: 'next', label: 'On call', name: 'Lakshmi is on the call',
      note: 'She asks for the total price and what’s included, and confirms per-plate maths out loud.',
      tip: 'Press Next step: the vendor gives a price.',
      toast: { title: 'Sri Sai Tent House picked up', body: 'Lakshmi is asking for the price.' },
      calls: q([call('v1', 'talking', 3), call('v2', 'queued')]),
    },
    {
      ...calling, id: 'check-in-1', focus: 'call-next', label: 'Check-in', name: 'Check in with the user',
      note: 'After each call the app says the quote and asks: book this one, or call the next vendor?',
      tip: 'Tap “Call next vendor” (or “Book this” to stop here).',
      toast: { title: 'Sri Sai Tent House: ₹32,000', body: 'Call 1 of 4 done' },
      calls: q([call('v1', 'quoted', 4), call('v2', 'queued')]),
      step: step('v1', 1), say: step('v1', 1).say,
      on: { stepNext: 'call-2', stepBook: 'book', stepAll: 'quotes' },
    },
    {
      ...calling, id: 'call-2', focus: 'next', label: 'Call 2', name: 'Calling the next vendor',
      note: 'The user said “next”, so Lakshmi calls the second vendor.',
      tip: 'Press Next step: this vendor quotes too.',
      calls: q([call('v1', 'quoted', 4), call('v2', 'talking', 1)]),
    },
    {
      ...calling, id: 'check-in-2', focus: 'show-all', label: 'Check-in 2', name: 'Second check-in',
      note: 'Two quotes so far. The user can keep going, book one, or see everything.',
      tip: 'Tap “Show all quotes”.',
      toast: { title: 'Laxmi Decorators & Caterers: ₹35,500', body: 'Call 2 of 4 done' },
      calls: q([call('v1', 'quoted', 4), call('v2', 'quoted', 2)]),
      step: step('v2', 2), say: step('v2', 2).say,
      on: { stepAll: 'quotes', stepBook: 'book', stepNext: 'quotes' },
    },
    {
      ...calling, id: 'quotes', focus: 'book-first', label: 'Quotes', stage: 'results', name: 'All quotes so far',
      note: 'Only the vendors actually called are compared. The other two were never bothered.',
      tip: 'Tap “Book this” on Sri Sai Tent House.',
      calls: finalCalls, results: res, say: res.say,
      on: { choose: 'book' },
    },
    ...bookingFrames(calling, res, finalCalls),
  ];
}

function bookingFrames(calling, res, calls) {
  const sriSai = entry('v1');
  return [
    {
      ...calling, id: 'book', focus: 'yes-book', label: 'Book', stage: 'confirm', name: 'Confirm the choice',
      note: 'Nothing is booked without a clear yes from the user.',
      tip: 'Tap “Yes, book”.',
      calls, results: res, chosenId: 'v1',
      say: `${sriSai.vendor.name}, ${sriSai.priceText}. Shall I call them to confirm the booking?`,
      on: { book: 'confirming', no: 'quotes' },
    },
    {
      ...calling, id: 'confirming', focus: 'next', label: 'Confirming', stage: 'confirm', name: 'Confirmation call',
      note: 'Lakshmi calls the vendor back to confirm the price and ask them to hold the date. She never agrees to a payment.',
      tip: 'Press Next step: the vendor confirms.',
      calls, results: res, chosenId: 'v1',
      booking: { vendor: sriSai.vendor, price: 32000, status: 'calling' },
    },
    {
      ...calling, id: 'booked', focus: 'whatsapp', label: 'Booked', stage: 'summary', name: 'Booked',
      note: 'The vendor confirmed. The user gets their number, the agreed price, and a WhatsApp summary to share.',
      tip: 'Tap “Share on WhatsApp”, or Start over in this panel.',
      toast: { title: 'Sri Sai Tent House confirmed', body: 'Your booking is confirmed.' },
      calls, results: res, chosenId: 'v1',
      booking: { vendor: sriSai.vendor, price: 32000, status: 'confirmed', say: 'Booked. Sri Sai Tent House confirmed ₹32,000. I have put their number on screen.' },
      say: 'Booked. Sri Sai Tent House confirmed ₹32,000.',
    },
  ];
}

export function buildFrames(mode) {
  return (mode === 'sequential' ? sequentialFrames() : parallelFrames()).map((f) => ({ ...base, ...f }));
}

export function chosenEntry(frame) {
  return frame.chosenId ? entry(frame.chosenId) : null;
}
