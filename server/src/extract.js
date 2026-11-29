// Reads a finished call transcript and pulls out the quote.
import { chatJson } from './llm.js';
import { findAmounts } from './numbers.js';

const OUTCOMES = ['bad_line', 'no_response', 'quoted', 'no_fixed_price', 'unavailable', 'needs_user', 'declined', 'alt_offer', 'confirmed', 'not_confirmed'];

const SYSTEM = `You read a phone call transcript between an AI assistant ("assistant") and a local vendor ("user")
in Hyderabad. The vendor may speak Telugu, Hindi, Urdu or English. Extract what the vendor offered.

Return JSON:
{
  "outcome": one of ${OUTCOMES.join(', ')},
  "totalPrice": integer rupees for the WHOLE job, or null,
  "includes": short English list of what the price includes,
  "excludes": short English list of extra charges not included (e.g. "GST", "transport"),
  "catch": one short English phrase about any condition or limitation, or null,
  "altOffer": if they offered something different (fewer people, another date), describe it in English, else null,
  "priceChanged": true if the vendor changed their price during the call,
  "vendorQuestion": a question the vendor asked that the customer must answer, or null,
  "vendorLanguage": "te" | "hi" | "ur" | "en"
}
Rules:
- "quoted": the vendor said ANY price for the job. It is still "quoted" if GST or other extras are not included,
  if they ask for an advance, or if the price changed during the call. Put extras in "excludes", the advance in "catch".
- If the vendor quoted per plate / per hour, multiply by the quantity in the requirement for totalPrice.
- If the price changed during the call, use the LAST price the vendor agreed to, and set priceChanged true.
- "needs_user": ONLY if the vendor explicitly asks to speak to the real customer, or refuses to talk to an AI/assistant.
- "declined": the vendor said they are busy, it's not a good time, call later, or simply "no" to talking. Put the reason in "catch" (e.g. "busy, said call later").
- "no_fixed_price": ONLY if the vendor gave no price at all ("come and see", "depends", "can't say on phone").

Example: vendor says "550 per plate, tent 8000" then later "33,000 final, GST extra, advance 5000"
-> {"outcome":"quoted","totalPrice":33000,"excludes":["GST"],"catch":"wants 5,000 advance","priceChanged":true, ...}

More rules:
- "unavailable": not available on that date, or doesn't do this work.
- "alt_offer": only offered a smaller package or another date.
- In a confirmation call (mode confirm), use "confirmed" if the vendor agreed to the booking at the price, else "not_confirmed".`;

export async function extractQuote({ transcript, requirement, budget, mode = 'quote' }) {
  // Picked up but never said a word (Lakshmi asked "are you still there?" and hung up).
  if (transcript && !/^user:\s*\S/m.test(transcript)) {
    return { outcome: 'no_response', totalPrice: null, includes: [], excludes: [], catch: 'Picked up but did not speak', altOffer: null };
  }
  if (!transcript || transcript.trim().length < 10) {
    return { outcome: 'no_fixed_price', totalPrice: null, includes: [], excludes: [], catch: 'Call ended before a price', altOffer: null };
  }
  const q = await chatJson(
    SYSTEM,
    `Mode: ${mode}\nRequirement: ${requirement}\nCustomer budget: ${budget ?? 'not given'}\n\nTranscript:\n${transcript.slice(-6000)}`,
    { maxTokens: 500 },
  );

  // Models sometimes answer "33,000" or "₹33000" instead of a number.
  const price = Number(String(q.totalPrice ?? '').replace(/[^\d.]/g, ''));
  const quote = {
    outcome: OUTCOMES.includes(q.outcome) ? q.outcome : 'no_fixed_price',
    totalPrice: Number.isFinite(price) && price > 0 ? Math.round(price) : null,
    includes: Array.isArray(q.includes) ? q.includes.slice(0, 6) : [],
    excludes: Array.isArray(q.excludes) ? q.excludes.slice(0, 6) : [],
    catch: q.catch || null,
    altOffer: q.altOffer || null,
    priceChanged: Boolean(q.priceChanged),
    vendorQuestion: q.vendorQuestion || null,
    vendorLanguage: q.vendorLanguage || null,
  };

  // Safety net: the total should be a number that was actually said on the call
  // (or a per-unit price times quantity, which the agent says out loud anyway).
  if (quote.totalPrice) {
    const spoken = findAmounts(transcript);
    const plain = (transcript.match(/\d[\d,]{2,}/g) ?? []).map((s) => Number(s.replace(/,/g, '')));
    if (![...spoken, ...plain].includes(quote.totalPrice)) quote.unverifiedPrice = true;
  }
  if (quote.outcome === 'quoted' && !quote.totalPrice) quote.outcome = 'no_fixed_price';
  // A smaller package or another date must never be ranked as the cheapest full quote.
  if (quote.outcome === 'quoted' && quote.altOffer && mode === 'quote') quote.outcome = 'alt_offer';
  // "GST extra / plus GST / GST alag" said by the vendor but missed by the model.
  const vendorLines = transcript.split('\n').filter((l) => l.startsWith('user:')).join(' ');
  if (/gst\s*(extra|separate|alag|add|kaadu|ledu)|plus\s*gst|\+\s*gst|without\s*gst/i.test(vendorLines)
    && !quote.excludes.some((e) => /gst/i.test(e))) {
    quote.excludes.push('GST');
  }
  return quote;
}
