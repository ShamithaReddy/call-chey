// What we need to know before we can call vendors, decided by code (not the LLM)
// so the flow is predictable.

export const CATEGORIES = ['catering', 'tent', 'tempo', 'plumber', 'painter', 'electrician', 'other'];

// Budget is asked last for every service; the user can say "no budget".
const REQUIRED = {
  catering: ['service', 'when', 'area', 'headcount', 'food', 'budget'],
  tent: ['service', 'when', 'area', 'headcount', 'budget'],
  tempo: ['service', 'when', 'area', 'destination', 'budget'],
  plumber: ['service', 'when', 'area', 'budget'],
  painter: ['service', 'when', 'area', 'budget'],
  electrician: ['service', 'when', 'area', 'budget'],
  other: ['service', 'when', 'area', 'budget'],
};

// The category decides which questions we ask, so we don't leave it to the LLM alone.
const CATEGORY_WORDS = [
  ['catering', /cater|food|lunch|dinner|breakfast|plates?\b|bhojan|khana|bhojanam|vanta/i],
  ['tent', /tent|shamiana|pandal|decorat/i],
  ['tempo', /tempo|shift|mover|packer|truck|transport|luggage/i],
  ['plumber', /plumb|tap|leak|pipe|nalla|nallā/i],
  ['painter', /paint/i],
  ['electrician', /electric|wiring|fan|light\b|switch/i],
];

export function inferCategory(text) {
  if (!text) return null;
  const hit = CATEGORY_WORDS.find(([, re]) => re.test(text));
  return hit ? hit[0] : null;
}

// One question per missing field, in the order we ask them (English; translated before speaking).
const QUESTIONS = {
  service: 'What service do you need? For example catering, tent, plumber, painter or a tempo.',
  area: 'Which area should the vendor come to?',
  when: 'When do you need it?',
  headcount: 'For how many people?',
  food: 'Veg, non-veg, or both?',
  destination: 'Where should the tempo go to?',
  budget: 'What is your budget for this? You can also say no budget.',
};

const FOOD_LABEL = { veg: 'veg', nonveg: 'non-veg', both: 'veg and non-veg' };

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
    noBudget: false,
    details: null,
    later: null, // a second service the user asked for, handled after this one
  };
}

/** Merge an update into the slots. Only known keys, and null/"" never wipes a value. */
export function mergeSlots(current, update = {}) {
  const next = { ...emptySlots(), ...current };
  for (const key of Object.keys(emptySlots())) {
    const v = update[key];
    if (v === undefined || v === null || v === '') continue;
    if (key === 'noBudget') {
      next.noBudget = v === true || v === 'true';
      if (next.noBudget) next.budget = null;
    } else if (key === 'headcount' || key === 'budget') {
      const n = Number(String(v).replace(/[^\d.]/g, ''));
      if (Number.isFinite(n) && n > 0) {
        next[key] = Math.round(n);
        if (key === 'budget') next.noBudget = false;
      }
    } else if (key === 'category') {
      next.category = CATEGORIES.includes(v) ? v : 'other';
    } else if (key === 'food') {
      const f = String(v).toLowerCase();
      next.food = f.includes('both') ? 'both' : f.includes('non') ? 'nonveg' : f.includes('veg') ? 'veg' : next.food;
    } else {
      next[key] = String(v).trim();
    }
  }
  // Trust the words over a vague category: "catering" must always ask headcount and veg/non-veg.
  const inferred = inferCategory(`${next.service ?? ''} ${next.details ?? ''}`);
  if (inferred && (!next.category || next.category === 'other' || (inferred === 'catering' && next.category === 'tent'))) {
    next.category = inferred;
  }
  if (next.service && !next.category) next.category = 'other';
  return next;
}

// "vendor services", "someone", "help" are not something we can search for.
const VAGUE_SERVICE = /^(a |some )?(vendor|vendors|service|services|vendor services?|someone|somebody|help|work|person|people|guy|worker|agent|thing|stuff)$/i;

export function isVagueService(service) {
  return !service || VAGUE_SERVICE.test(String(service).trim());
}

export function missingFields(slots) {
  const required = REQUIRED[slots.category] ?? REQUIRED.other;
  return required.filter((field) => {
    if (field === 'budget') return !slots.budget && !slots.noBudget;
    if (field === 'service') return isVagueService(slots.service);
    return slots[field] === null || slots[field] === undefined || slots[field] === '';
  });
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
    what = `${FOOD_LABEL[slots.food]} ${what}`;
  }
  if (slots.headcount) what += ` for ${slots.headcount} people`;
  parts.push(what);
  if (slots.when) parts.push(slots.when);
  if (slots.area) parts.push(slots.destination ? `from ${slots.area} to ${slots.destination}` : slots.area);
  if (slots.budget) parts.push(`under ₹${slots.budget.toLocaleString('en-IN')}`);
  else if (slots.noBudget) parts.push('no fixed budget');
  return parts.join(', ');
}

/** One line we give the calling agent, e.g. "tent and veg catering for 50 people". */
export function requirementText(slots) {
  let text = slots.service ?? 'a service';
  if (slots.category === 'catering' && slots.food && !/veg/i.test(text)) {
    text = `${FOOD_LABEL[slots.food]} ${text}`;
  }
  if (slots.headcount) text += ` for ${slots.headcount} people`;
  if (slots.destination) text += `, from ${slots.area} to ${slots.destination}`;
  if (slots.details) text += ` (${slots.details})`;
  return text;
}

/** What we type into Google Places. */
export function searchQuery(slots, { simple = false } = {}) {
  const byCategory = {
    catering: 'caterers',
    tent: 'tent house',
    tempo: 'packers and movers tempo',
    plumber: 'plumber',
    painter: 'house painter',
    electrician: 'electrician',
  };
  const what = byCategory[slots.category] ?? slots.service ?? 'services';
  // Fallback: just the main town ("Anakapalli Warangal" -> "plumber in Warangal").
  if (simple) return `${what} in ${String(slots.area ?? '').split(/[ ,]+/).filter(Boolean).pop() ?? ''}`.trim();
  return `${what} near ${slots.area}`;
}
