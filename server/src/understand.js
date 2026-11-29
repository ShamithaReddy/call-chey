// Turns one spoken sentence into: what the user wants (intent), updated slots,
// and what the app should say back (in the user's language).
import { chatJson, chatText } from './llm.js';
import { parseAmount } from './numbers.js';
import { CATEGORIES, mergeSlots, missingFields, nextQuestion, readBackText } from './slots.js';

const STOP_WORDS = ['stop', 'aapu', 'aapandi', 'aagu', 'ruko', 'ruk jao', 'cancel', 'band karo'];
const BACKCHANNELS = ['hmm', 'hm', 'mm', 'ok', 'okay', 'haan', 'ha', 'accha', 'achha', 'avunu', 'sare', 'sari', 'ji', 'yes yes'];

const NO_BUDGET = /no budget|not fixed|any (price|budget)|budget (ledu|nahi|nahin|ledhu)|koi budget nahi|you decide|meeru cheppandi|aap batao|ఏదైనా|బడ్జెట్ లేదు|कोई बजट नहीं/i;

const FOOD_WORDS = /veg|vegetarian|non|chicken|mutton|fish|egg|both|dono|rendu|rendoo|వెజ్|నాన్|వెజిటేరియన్|శాకాహార|శాఖాహార|మాంసాహార|చికెన్|మటన్|రెండు|రెండూ|वेज|नॉन|नान|शाकाहारी|मांसाहारी|चिकन|मटन|दोनों|दोनो/i;
const BOTH_FOOD = /both|dono|donon|rendu|rendoo|రెండు|రెండూ|రెండిటి|రెండింటి|दोनों|दोनो|veg\s*(and|aur|&|,)?\s*non|వెజ్.*నాన్|वेज.*नॉन/i;
const PEOPLE_WORDS = /people|persons|members|guests|mandi|mandiki|log|logon|logo|మంది|मंदी|लोग|लोगों|पीपल/i;
const GREETING = /^(hello|hi|hey|namaste|namaskaram|namaskar|హలో|नमस्ते|నమస్కారం)[.!? ]*$/i;

/** Keep only updates the user really said; the LLM sometimes fills gaps with guesses. */
function guardUpdates(updates, transcript, pendingField, slots) {
  const t = transcript.toLowerCase();
  // Food is only set when food words were actually said ("No." must not become "veg").
  if (pendingField === 'food' && BOTH_FOOD.test(t)) updates.food = 'both';
  else if (updates.food && !FOOD_WORDS.test(t)) delete updates.food;
  // A number said while answering another question is not a new headcount ("2 kavali" for veg+non-veg).
  if (updates.headcount && slots.headcount && pendingField !== 'headcount' && !PEOPLE_WORDS.test(t)) delete updates.headcount;
  // The area must be the place the user said, never a "similar" famous one (Kokapet must not become Kukatpally).
  if (updates.area) {
    const said = t.replace(/[^\p{L}\p{N} ]/gu, ' ');
    const key = String(updates.area).toLowerCase().slice(0, 4);
    if (!said.includes(key)) {
      const words = transcript.replace(/[.,!?]/g, '').trim().split(/\s+/);
      if (pendingField === 'area' && words.length <= 3) updates.area = words.join(' ');
      else delete updates.area;
    }
  }
  return updates;
}

const LANGUAGE_NAMES = { 'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'en-IN': 'English' };

function normalise(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** Cheap checks that don't need the LLM. Returns an intent or null. */
export function quickIntent(transcript, { duringPlayback = false } = {}) {
  const t = normalise(transcript);
  if (!t || t.length < 2) return 'unclear';
  const words = t.split(' ');
  if (words.length <= 3 && STOP_WORDS.some((w) => t === w || t.startsWith(`${w} `) || t.endsWith(` ${w}`))) return 'stop';
  if (duringPlayback && words.length <= 2 && words.every((w) => BACKCHANNELS.includes(w))) return 'backchannel';
  return null;
}

const SYSTEM = `You understand short voice requests from people in Hyderabad who want to book a local service
(tent, catering, tempo/movers, plumber, painter, electrician...). They mix Telugu, Hindi and English.

Return JSON:
{
  "intent": "new_request" | "correction" | "confirm" | "deny" | "choose_vendor" | "more_vendors" | "other",
  "slotUpdates": {
    "service": short English name of the service only, e.g. "tent and catering". Never add veg/non-veg or numbers here,
    "category": one of ${CATEGORIES.join(', ')},
    "when": when they need it, translated to English, e.g. "tomorrow evening, ready by 6 pm" (repu = tomorrow, ellundi = day after tomorrow, kal = tomorrow/yesterday by context, parson = day after tomorrow, sayantram/shaam = evening, raatri/raat = night, podduna/subah = morning),
    "area": the locality name exactly as the user said it (e.g. "Kokapet", "Miyapur"). Never replace it with a different, better-known locality,
    "destination": only for tempo/moving,
    "headcount": integer number of people,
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
- If the app just asked a question (pendingQuestion), an answer to it is "correction" with that field filled, even a short one like "60" or "no budget".
- "repu" = tomorrow, "sayantram" = evening, "mandiki" = for people, "kavali" = need, "lopu" = under/within.`;

function englishReply({ intent, stage, slots, choice, hasOptions }) {
  if (intent === 'unclear') return "It's a bit noisy. Can you say that again?";
  if (intent === 'stop') return 'Okay, I have stopped.';
  if (intent === 'more_vendors') return 'Okay, calling 3 more vendors.';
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

  // No prices came back, so the question on screen was "Should I try 3 more?":
  // yes means call more, no means go back and change the request (never "which one to book?").
  if (stage === 'results' && options.length === 0) {
    if (intent === 'confirm') intent = 'more_vendors';
    else if (intent === 'deny' || intent === 'other') intent = 'change_request';
  }

  const choice = choiceIndex ? options[choiceIndex - 1] : null;
  const sayEnglish = englishReply({ intent, stage, slots: nextSlots, choice, hasOptions: options.length > 0 });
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
