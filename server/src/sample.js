// A scripted sample run so anyone can see the full flow without API keys.
// The UI labels every screen of it "Sample run · example data, not live".
import { emit } from './events.js';
import { createRequest } from './store.js';
import { rankResults, priceText } from './rank.js';

const SLOTS = {
  service: 'tent and veg catering',
  category: 'catering',
  when: 'tomorrow evening, ready by 6 pm',
  area: 'Kukatpally',
  headcount: 50,
  food: 'veg',
  budget: 40000,
};

const VENDORS = [
  { id: 'v1', name: 'Sri Sai Tent House', address: 'KPHB Colony, Kukatpally', rating: 4.3, ratingCount: 212, distanceKm: 1.2, phone: '+910000000001', calledPhone: '+910000000001' },
  { id: 'v2', name: 'Laxmi Decorators & Caterers', address: 'Allwyn Colony, Kukatpally', rating: 4.1, ratingCount: 98, distanceKm: 2.4, phone: '+910000000002', calledPhone: '+910000000002' },
  { id: 'v3', name: 'Ganesh Tent & Light', address: 'Balanagar Main Rd, Kukatpally', rating: 4.0, ratingCount: 51, distanceKm: 3.1, phone: '+910000000003', calledPhone: '+910000000003' },
  { id: 'v4', name: 'Balaji Function Services', address: 'Moosapet, Kukatpally', rating: 3.8, ratingCount: 40, distanceKm: 4.0, phone: '+910000000004', calledPhone: '+910000000004' },
];

// What Lakshmi says just before each vendor line in the sample.
const ASKS = {
  v1: 'Namaskaram, 50 mandiki tent and veg catering repu sayantram Kukatpally lo kavali. Total entha avutundi?',
  v2: 'Namaste, kal shaam 50 logon ke liye tent aur veg catering chahiye. Total kitna hoga?',
  v3: 'Namaskaram, repu sayantram 50 mandiki tent kavali. Available aa?',
  v4: 'Namaskaram, repu sayantram Kukatpally lo tent and catering kavali. Price cheppagalara?',
};

const QUOTES = {
  v1: { outcome: 'quoted', totalPrice: 32000, includes: ['tent', 'plates'], excludes: [], catch: 'setup only by 6 pm', altOffer: null },
  v2: { outcome: 'quoted', totalPrice: 35500, includes: ['tent', 'catering', 'transport'], excludes: [], catch: null, altOffer: null },
  v3: { outcome: 'alt_offer', totalPrice: 28000, includes: ['tent'], excludes: ['GST'], catch: null, altOffer: 'only for 40 people' },
  v4: { outcome: 'no_fixed_price', totalPrice: null, includes: [], excludes: [], catch: 'said come and see the place', altOffer: null },
};

// [ms from start, vendorId, uiStatus, snippet]
const TIMELINE = [
  [800, 'v1', 'ringing'], [900, 'v2', 'ringing'], [1000, 'v3', 'ringing'], [1100, 'v4', 'ringing'],
  [3000, 'v1', 'talking', 'Avunu, 50 mandiki tent untundi.'],
  [3600, 'v2', 'talking', 'Haan ji, kal shaam available hai.'],
  [4200, 'v4', 'no_answer'],
  [5200, 'v3', 'talking', '40 mandiki aithe chestham.'],
  [6500, 'v4', 'retrying'],
  [8000, 'v1', 'talking', 'Plates tho kalipi 32,000 avuthundi, 6 ki set chestham.'],
  [9000, 'v4', 'talking', 'Vachi chudandi, phone lo cheppalemu.'],
  [10000, 'v2', 'talking', 'Transport ke saath 35,500 total.'],
  [11500, 'v1', 'quoted'], [12500, 'v3', 'alt_offer'], [13500, 'v2', 'quoted'], [14500, 'v4', 'no_price'],
];

export function startSampleRun() {
  const request = createRequest({ slots: SLOTS, language: 'en-IN', sample: true });
  request.status = 'calling';
  request.vendors = VENDORS;
  request.calls = VENDORS.map((v) => ({ vendorId: v.id, mode: 'quote', attempts: 1, uiStatus: 'ringing', quote: null, done: false }));

  setTimeout(() => {
    emit(request.id, 'sample', { label: 'Sample run · example data, not live' });
    emit(request.id, 'vendors', { vendors: VENDORS, testMode: false });
  }, 300);

  for (const [at, vendorId, uiStatus, snippet] of TIMELINE) {
    setTimeout(() => {
      const call = request.calls.find((c) => c.vendorId === vendorId);
      call.uiStatus = uiStatus;
      if (uiStatus === 'talking' && !call.connectedAt) call.connectedAt = new Date().toISOString();
      if (snippet) {
        call.lines = call.lines ?? [];
        if (!call.lines.length) call.lines.push({ who: 'lakshmi', text: ASKS[vendorId] });
        call.lines.push({ who: 'vendor', text: snippet });
        const price = snippet.match(/\d{2},?\d{3}/);
        if (price) call.livePrice = Number(price[0].replace(',', ''));
        call.snippet = `Vendor: ${snippet}`;
      }
      const final = ['quoted', 'alt_offer', 'no_price'].includes(uiStatus);
      if (final) {
        call.done = true;
        call.quote = QUOTES[vendorId];
      }
      emit(request.id, 'call', call);
    }, at);
  }

  setTimeout(() => {
    const entries = request.calls.map((c) => ({ vendor: VENDORS.find((v) => v.id === c.vendorId), quote: c.quote, uiStatus: c.uiStatus, lines: c.lines ?? [], durationSec: 40 }));
    const { ranked, alternatives, others, summary } = rankResults(entries, SLOTS.budget);
    request.results = {
      ranked: ranked.map((e) => ({ ...e, priceText: priceText(e.quote) })),
      alternatives,
      others,
      say: summary,
      sayEnglish: summary,
    };
    request.status = 'results';
    emit(request.id, 'results', request.results);
  }, 15500);

  return request;
}

export function sampleBooking(request, vendorId) {
  const entry = request.results.ranked.find((e) => e.vendor.id === vendorId) ?? request.results.ranked[0];
  request.status = 'booking';
  request.booking = { vendor: entry.vendor, price: entry.quote.totalPrice, status: 'calling' };
  emit(request.id, 'booking', request.booking);
  setTimeout(() => {
    request.booking.status = 'confirmed';
    request.booking.sayEnglish = request.booking.say = `Booked. ${entry.vendor.name} confirmed ${priceText(entry.quote)}.`;
    request.status = 'booked';
    emit(request.id, 'booking', request.booking);
  }, 4000);
}
