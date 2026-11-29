// What we need to know before we can call vendors, decided by code (not the LLM)
// so the flow is predictable.

export const CATEGORIES = ['catering', 'tent', 'tempo', 'plumber', 'painter', 'electrician', 'other'];

const REQUIRED = {
  catering: ['service', 'when', 'area', 'headcount', 'food'],
  tent: ['service', 'when', 'area', 'headcount'],
  tempo: ['service', 'when', 'area', 'destination'],
  plumber: ['service', 'when', 'area'],
  painter: ['service', 'when', 'area'],
  electrician: ['service', 'when', 'area'],
  other: ['service', 'when', 'area'],
};

// One question per missing field, in the order we ask them (English; translated before speaking).
const QUESTIONS = {
  service: 'What service do you need?',
  area: 'Which area should the vendor come to?',
  when: 'When do you need it?',
  headcount: 'For how many people?',
  food: 'Veg or non-veg?',
  destination: 'Where should the tempo go to?',
};

export function emptySlots() {
  return {
    service: null,
    category: null,
    when: null,
    area: null,
    destination: null,
    headcount: null,
    food: null,
    budget: null,
    details: null,
  };
}

/** Merge an update into the slots. Only known keys, and null/"" never wipes a value. */
export function mergeSlots(current, update = {}) {
  const next = { ...emptySlots(), ...current };
  for (const key of Object.keys(emptySlots())) {
    const v = update[key];
    if (v === undefined || v === null || v === '') continue;
    if (key === 'headcount' || key === 'budget') {
      const n = Number(String(v).replace(/[^\d.]/g, ''));
      if (Number.isFinite(n) && n > 0) next[key] = Math.round(n);
    } else if (key === 'category') {
      next.category = CATEGORIES.includes(v) ? v : 'other';
    } else if (key === 'food') {
      const f = String(v).toLowerCase();
      next.food = f.includes('non') ? 'nonveg' : f.includes('veg') ? 'veg' : next.food;
    } else {
      next[key] = String(v).trim();
    }
  }
  if (next.service && !next.category) next.category = 'other';
  return next;
}

export function missingFields(slots) {
  const required = REQUIRED[slots.category] ?? REQUIRED.other;
  return required.filter((field) => slots[field] === null || slots[field] === undefined || slots[field] === '');
}

export function nextQuestion(slots) {
  const missing = missingFields(slots);
  return missing.length ? { field: missing[0], question: QUESTIONS[missing[0]] } : null;
}

/** "Tent and veg catering for 50 people, tomorrow evening, Kukatpally, under ₹40,000." */
export function readBackText(slots) {
  const parts = [];
  let what = slots.service ?? 'your request';
  if (slots.food && slots.category === 'catering' && !/veg/i.test(what)) {
    what = `${slots.food === 'veg' ? 'veg' : 'non-veg'} ${what}`;
  }
  if (slots.headcount) what += ` for ${slots.headcount} people`;
  parts.push(what);
  if (slots.when) parts.push(slots.when);
  if (slots.area) parts.push(slots.destination ? `from ${slots.area} to ${slots.destination}` : slots.area);
  if (slots.budget) parts.push(`under ₹${slots.budget.toLocaleString('en-IN')}`);
  return parts.join(', ');
}

/** One line we give the calling agent, e.g. "tent and veg catering for 50 people". */
export function requirementText(slots) {
  let text = slots.service ?? 'a service';
  if (slots.category === 'catering' && slots.food && !/veg/i.test(text)) {
    text = `${slots.food === 'veg' ? 'veg' : 'non-veg'} ${text}`;
  }
  if (slots.headcount) text += ` for ${slots.headcount} people`;
  if (slots.destination) text += `, from ${slots.area} to ${slots.destination}`;
  if (slots.details) text += ` (${slots.details})`;
  return text;
}

/** What we type into Google Places. */
export function searchQuery(slots) {
  const byCategory = {
    catering: 'caterers',
    tent: 'tent house',
    tempo: 'packers and movers tempo',
    plumber: 'plumber',
    painter: 'house painter',
    electrician: 'electrician',
  };
  const what = byCategory[slots.category] ?? slots.service ?? 'services';
  return `${what} near ${slots.area}`;
}
