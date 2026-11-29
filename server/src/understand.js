// Turns one spoken sentence into: what the user wants (intent), updated slots,
// and what the app should say back (in the user's language).
import { chatJson, chatText } from './llm.js';
import { parseAmount } from './numbers.js';
import { CATEGORIES, inferCategory, mergeSlots, missingFields, nextQuestion, readBackText } from './slots.js';

const STOP_WORDS = ['stop', 'aapu', 'aapandi', 'cancel', 'band karo', 'ఆపు', 'ఆపండి', 'बंद करो'];
// "Wait" pauses the conversation (nothing is lost); "stop" ends it.
const WAIT = /\b(wait|hold on|one (min|minute|sec|second)|just a (min|minute|sec|second)|ek minute|ek min|ruko|rukiye|ruk jao|aagu|aagandi|agu|oka nimisham|okka nimisham|undandi)\b|ఒక్క నిమిషం|ఒక నిమిషం|ఆగు|ఆగండి|ఉండండి|एक मिनट|एक minute|रुको|रुकिए|ज़रा रुको/i;
const BACKCHANNELS = ['hmm', 'hm', 'mm', 'ok', 'okay', 'haan', 'ha', 'accha', 'achha', 'avunu', 'sare', 'sari', 'ji', 'yes yes'];

const NO_BUDGET = /no budget|not fixed|any (price|budget)|budget (ledu|nahi|nahin|ledhu)|koi budget nahi|you decide|meeru cheppandi|aap batao|ఏదైనా|బడ్జెట్ లేదు|कोई बजट नहीं/i;

const FOOD_WORDS = /veg|vegetarian|non|chicken|mutton|fish|egg|both|dono|rendu|rendoo|వెజ్|నాన్|వెజిటేరియన్|శాకాహార|శాఖాహార|మాంసాహార|చికెన్|మటన్|రెండు|రెండూ|वेज|नॉन|नान|शाकाहारी|मांसाहारी|चिकन|मटन|दोनों|दोनो/i;
const BOTH_FOOD = /both|dono|donon|rendu|rendoo|రెండు|రెండూ|రెండిటి|రెండింటి|दोनों|दोनो|veg\s*(and|aur|&|,)?\s*non|వెజ్.*నాన్|वेज.*नॉन/i;
const PEOPLE_WORDS = /people|persons|members|guests|mandi|mandiki|log|logon|logo|మంది|मंदी|लोग|लोगों|पीपल/i;
const GREETING = /^(hello|hi|hey|namaste|namaskaram|namaskar|హలో|नमस्ते|నమస్కారం)[.!? ]*$/i;

const NEAR_WORDS = /\b(near|nearby|daggara|daggira|paas|ke paas|lo|mein|side)\b|దగ్గర|దగ్గరలో|లో|के पास|पास|में/giu;
const SAME_VENDOR = [['tent', 'catering']]; // one vendor often does both

/** "catering and electrician" -> first one now, the other later. Returns the later one or null. */
function splitServices(updates) {
  if (!updates.service) return null;
  const parts = String(updates.service).split(/\s*(?:,|\band\b|&|\+|aur|inka|ఇంకా)\s*/i).filter(Boolean);
  if (parts.length < 2) return null;
  const cats = parts.map((x) => inferCategory(x));
  const distinct = [...new Set(cats.filter(Boolean))];
  if (distinct.length < 2) return null;
  if (distinct.length === 2 && SAME_VENDOR.some(([a, b]) => distinct.includes(a) && distinct.includes(b))) return null;
  updates.service = parts[0];
  updates.category = cats[0] ?? undefined;
  return parts.slice(1).join(' and ');
}

/** Keep only updates the user really said; the LLM sometimes fills gaps with guesses. */
function guardUpdates(updates, transcript, pendingField, slots) {
  const t = transcript.toLowerCase();
  // Area: drop "near"-type words and any non-English script left inside it.
  if (updates.area) {
    let a = String(updates.area).replace(NEAR_WORDS, ' ');
    if (/[a-z]/i.test(a)) a = a.replace(/[^\p{Script=Latin}\d ,.-]/gu, ' ');
    updates.area = a.replace(/\s*,\s*/g, ', ').replace(/\s{2,}/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '');
    if (!updates.area) delete updates.area;
  }
  // Food is only set when food words were actually said ("No." must not become "veg").
  const saysTwo = /^\s*(2|rendu|రెండు)\b|\b2\s*(కావాలి|kavali|chahiye|चाहिए)/i.test(t);
  if (pendingField === 'food' && (BOTH_FOOD.test(t) || saysTwo)) updates.food = 'both';
  else if (updates.food && !FOOD_WORDS.test(t)) delete updates.food;
  // A number said while answering another question is not a new headcount ("2 kavali" for veg+non-veg).
  if (updates.headcount && slots.headcount && pendingField !== 'headcount' && !PEOPLE_WORDS.test(t)) delete updates.headcount;
  // The area must be the place the user said, never a "similar" famous one (Kokapet must not become Kukatpally).
  if (updates.area) {
    const said = t.replace(/[^\p{L}\p{N} ]/gu, ' ');
    const key = String(updates.area).toLowerCase().replace(/[^a-z]/g, '').slice(0, 4);
    if (key && !said.replace(/[^a-z]/g, '').includes(key)) {
      const words = transcript.replace(/[.,!?]/g, '').trim().split(/\s+/);
      if (pendingField === 'area' && words.length <= 3) updates.area = words.join(' ');
      else delete updates.area;
    }
  }
  return updates;
}

const LANGUAGE_NAMES = { 'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'en-IN': 'English' };

function normalise(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** Cheap checks that don't need the LLM. Returns an intent or null. */
export function quickIntent(transcript, { duringPlayback = false } = {}) {
  const t = normalise(transcript);
  if (!t || (t.length < 2 && !/\d/.test(t))) return 'unclear';
  const words = t.split(' ');
  if (words.length <= 3 && STOP_WORDS.some((w) => t === w || t.startsWith(`${w} `) || t.endsWith(` ${w}`))) return 'stop';
  if (duringPlayback && words.length <= 2 && words.every((w) => BACKCHANNELS.includes(w))) return 'backchannel';
  if (words.length <= 5 && WAIT.test(transcript)) return 'wait';
  return null;
}

const SYSTEM = `You understand short voice requests from people in Hyderabad who want to book a local service
(tent, catering, tempo/movers, plumber, painter, electrician...). They mix Telugu, Hindi and English.

Return JSON:
{
  "intent": "new_request" | "correction" | "confirm" | "deny" | "choose_vendor" | "more_vendors" | "show_results" | "other",
  "slotUpdates": {
    "service": short English name of the service only, e.g. "tent and catering". Never add veg/non-veg or numbers here,
    "category": one of ${CATEGORIES.join(', ')},
    "when": when they need it, translated to English, e.g. "tomorrow evening, ready by 6 pm" (repu = tomorrow, ellundi = day after tomorrow, kal = tomorrow/yesterday by context, parson = day after tomorrow, sayantram/shaam = evening, raatri/raat = night, podduna/subah = morning),
    "area": the locality name(s) exactly as the user said them, in English letters, without words like near/daggara/దగ్గర/paas/lo (e.g. "Attapur, Upparpally, Hyderabad"). Never replace it with a different, better-known locality,
    "destination": only for tempo/moving,
    "headcount": integer number of people (for a range like 10-15, use the larger number),
    "food": "veg" | "nonveg" | "both" (only if they said it),
    "budget": integer rupees (40 thousand = 40000, 1.5 lakh = 150000, nalabhai velu = 40000),
    "noBudget": true only if they say there is no fixed budget ("no budget", "any price", "budget ledu", "koi budget nahi", "you decide"),
    "details": any other useful detail in English
  },
  "choiceIndex": 1-based number of the vendor they picked, or null
}
Rules:
- Only include slotUpdates fields the user actually said in THIS sentence. Never guess: if they didn't say veg or non-veg, leave "food" out.
- "confirm" = yes / avunu / haan / sare / start / go ahead / book it. "deny" = no / kaadu / nahi without new details.
- A sentence that changes one detail ("no, 60 people") is "correction" with only that field.
- In the results stage, "book the second one" / "rendo vaadini book chey" is "choose_vendor" with choiceIndex 2.
- In the results stage, "call more", "try others", "inka call chey", "aur call karo" is "more_vendors".
- In the step stage (after one call): "book them / book this" is "confirm"; "next", "call the next one", "inkokariki chey", "agla wala" is "more_vendors"; "show all", "enough", "results chupinchu", "bas" is "show_results".
- If the app just asked a question (pendingQuestion), an answer to it is "correction" with that field filled, even a short one like "60" or "no budget".
- "repu" = tomorrow, "sayantram" = evening, "mandiki" = for people, "kavali" = need, "lopu" = under/within.`;

function englishReply({ intent, stage, slots, choice, hasOptions }) {
  if (intent === 'unclear') return "It's a bit noisy. Can you say that again?";
  if (intent === 'stop') return 'Okay, I have stopped.';
  if (intent === 'wait') return "Sure, I'll wait. Tap the mic when you're ready.";
  if (intent === 'more_vendors') return 'Okay, calling 3 more vendors.';
  if (intent === 'book_current') return `${choice?.name ?? 'This vendor'}, ${choice?.priceText ?? ''}. Shall I call them to confirm the booking?`;
  if (intent === 'next_vendor') return 'Okay, calling the next vendor.';
  if (intent === 'show_results') return 'Okay, here are all the quotes so far.';
  if (intent === 'step_unclear') return 'Should I book them, call the next vendor, or show all the quotes?';
  if (intent === 'greeting') return 'Hello! What do you need? For example, catering for 50 people tomorrow in Kukatpally.';
  if (intent === 'change_request') {
    return 'Okay, I will not call more. Tell me what to change, like the area, the time or the budget.';
  }

  if (stage === 'results' || stage === 'confirm') {
    if (intent === 'choose_vendor' && choice) {
      return `${choice.name}, ${choice.priceText}. Shall I call them to confirm the booking?`;
    }
    if (intent === 'confirm' && stage === 'confirm') return 'Okay, calling them to confirm now.';
    if (intent === 'deny' && stage === 'confirm') return 'Okay, not booking this one. Which one would you like instead?';
    if (intent === 'deny') return 'Okay, I will not book any. Should I call 3 more vendors, or do you want to change the request?';
    return 'Which vendor should I book? You can say, book the first one.';
  }

  const q = nextQuestion(slots);
  if (intent === 'deny' && !q) return 'What should I change?';
  if (intent === 'confirm' && !q) return 'Okay, calling vendors now.';
  if (q) return q.question;
  return `${readBackText(slots)}. Shall I start calling?`;
}

export async function translate(text, language) {
  if (language === 'en-IN') return text;
  const name = LANGUAGE_NAMES[language] ?? 'English';
  const out = await chatText(
    [
      {
        role: 'system',
        content: `Translate the app's reply into natural, polite spoken ${name}, the way people in Hyderabad talk.
Write it in ${name} script. Keep numbers as digits, keep the ₹ sign, keep shop and place names in English letters.
Reply with only the translated sentence.`,
      },
      { role: 'user', content: text },
    ],
    { temperature: 0.3, maxTokens: 300 },
  );
  return out.replace(/<think>[\s\S]*?<\/think>/g, '').trim() || text;
}

/**
 * @param {object} input
 * @param {string} input.transcript  what Sarvam heard
 * @param {string} input.language    te-IN | hi-IN | en-IN
 * @param {string} input.stage       home | readback | results | confirm
 * @param {object} input.slots       current slots
 * @param {Array}  input.options     results stage: [{name, priceText}] in the order shown
 * @param {boolean} input.duringPlayback  true if the user interrupted the app (barge-in)
 */
export async function understand({ transcript, language, stage, slots, options = [], duringPlayback = false }) {
  let intent = quickIntent(transcript, { duringPlayback });
  let nextSlots = mergeSlots(slots);
  let choiceIndex = null;
  let budgetFlag = false;
  let laterNote = '';

  if (intent === 'wait') {
    const sayEnglish = englishReply({ intent, stage, slots: nextSlots });
    const say = await translate(sayEnglish, language).catch(() => sayEnglish);
    return { intent, transcript, language, slots: nextSlots, missing: missingFields(nextSlots), say, sayEnglish };
  }

  if (intent === 'backchannel') {
    return { intent, transcript, language, slots: nextSlots, missing: missingFields(nextSlots), say: '', sayEnglish: '' };
  }

  if (!intent) {
    const pending = nextQuestion(nextSlots);
    const context = {
      stage,
      currentSlots: nextSlots,
      pendingQuestion: stage === 'readback' && pending ? pending.question : undefined,
      options: stage === 'results' ? options.map((o, i) => `${i + 1}. ${o.name} ${o.priceText}`) : undefined,
    };
    const parsed = await chatJson(SYSTEM, `Context: ${JSON.stringify(context)}\nUser said: "${transcript}"`);
    intent = parsed.intent ?? 'other';
    const updates = guardUpdates(parsed.slotUpdates ?? {}, transcript, pending?.field, nextSlots);
    const later = splitServices(updates);
    if (later) {
      updates.later = later;
      delete updates.details; // details usually describe both services; keep this request clean
      laterNote = `I'll do one at a time. First ${updates.service}, then I'll help you with the ${later}. `;
    }
    if (stage === 'home' && GREETING.test(transcript.trim())) intent = 'greeting';

    // Numbers safety net: if we can clearly read an amount, trust it over the LLM.
    // "No budget" said in answer to the budget question: don't rely on the LLM alone.
    if (pending?.field === 'budget' && NO_BUDGET.test(transcript)) {
      updates.noBudget = true;
      if (intent === 'deny' || intent === 'other') intent = 'correction';
    }
    const spokenAmount = parseAmount(transcript);
    if (spokenAmount && spokenAmount >= 500 && ['new_request', 'correction'].includes(intent)) {
      if (updates.budget && Number(updates.budget) !== spokenAmount) budgetFlag = true;
      updates.budget = spokenAmount;
    }
    if (intent === 'new_request' && stage === 'home') nextSlots = mergeSlots(slots, updates);
    else nextSlots = mergeSlots(nextSlots, updates);

    if (Number.isInteger(parsed.choiceIndex) && parsed.choiceIndex >= 1 && parsed.choiceIndex <= options.length) {
      choiceIndex = parsed.choiceIndex;
      intent = 'choose_vendor';
    } else if (intent === 'choose_vendor') {
      intent = 'other';
    }
  }

  // One-by-one mode, after a call: book this vendor, call the next one, or stop and show everything.
  if (stage === 'step') {
    const current = options[0];
    if ((intent === 'confirm' || intent === 'choose_vendor') && current?.canBook) intent = 'book_current';
    else if (intent === 'more_vendors' || intent === 'deny' || (intent === 'confirm' && !current?.canBook)) intent = 'next_vendor';
    else if (intent !== 'show_results' && intent !== 'stop') intent = 'step_unclear';
  }

  // No prices came back, so the question on screen was "Should I try 3 more?":
  // yes means call more, no means go back and change the request (never "which one to book?").
  if (stage === 'results' && options.length === 0) {
    if (intent === 'confirm') intent = 'more_vendors';
    else if (intent === 'deny' || intent === 'other') intent = 'change_request';
  }

  const choice = choiceIndex ? options[choiceIndex - 1] : stage === 'step' ? options[0] : null;
  const sayEnglish = laterNote + englishReply({ intent, stage, slots: nextSlots, choice, hasOptions: options.length > 0 });
  const say = await translate(sayEnglish, language).catch(() => sayEnglish);

  return {
    intent,
    transcript,
    language,
    slots: nextSlots,
    missing: missingFields(nextSlots),
    readBack: readBackText(nextSlots),
    choiceIndex,
    budgetFlag,
    say,
    sayEnglish,
  };
}
