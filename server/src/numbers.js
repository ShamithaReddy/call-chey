// Turns spoken Indian amounts into integers (rupees).
// Handles digits ("40000", "40,000", "40k"), English ("40 thousand", "1.5 lakh"),
// Hindi ("chalis hazaar", "dedh lakh") and Telugu ("nalabhai velu", "okka laksha").
// The LLM also reads numbers; this is the deterministic safety net.

const WORD_NUMBERS = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  // Hindi / Urdu (romanised)
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7,
  aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachees: 25,
  pachchees: 25, tees: 30, paintees: 35, chalis: 40, chaalis: 40, paintalis: 45, pachas: 50,
  pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90, sau: 100, dedh: 1.5, dhai: 2.5, sava: 1.25,
  // Telugu (romanised)
  okati: 1, okka: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, nalugu: 4, aidu: 5, aaru: 6,
  edu: 7, enimidi: 8, tommidi: 9, padi: 10, iravai: 20, irvai: 20, muppai: 30, nalabhai: 40,
  nalabai: 40, yabhai: 50, yabai: 50, aravai: 60, debbai: 70, enabhai: 80, tombhai: 90, vanda: 100,
  // Hindi in Devanagari (how Bolna's transcriber writes it)
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'बत्तीस': 32, 'पैंतीस': 35, 'चालीस': 40, 'पैंतालीस': 45, 'पचास': 50,
  'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'सौ': 100, 'डेढ़': 1.5, 'ढाई': 2.5, 'सवा': 1.25,
};

const MULTIPLIERS = {
  k: 1_000, thousand: 1_000, thousands: 1_000, hazaar: 1_000, hazar: 1_000, hajar: 1_000,
  velu: 1_000, veyyi: 1_000, vela: 1_000,
  lakh: 100_000, lakhs: 100_000, lac: 100_000, laksha: 100_000, lakshalu: 100_000,
  crore: 10_000_000,
  'हज़ार': 1_000, 'हजार': 1_000, 'लाख': 100_000, 'करोड़': 10_000_000,
  'వేలు': 1_000, 'వెయ్యి': 1_000, 'లక్ష': 100_000, 'లక్షలు': 100_000,
};

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const TELUGU_DIGITS = '౦౧౨౩౪౫౬౭౮౯';

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/[౦-౯]/g, (d) => String(TELUGU_DIGITS.indexOf(d)))
    .replace(/₹|rs\.?|rupees?|rupaye|roopayalu|रुपये|रुपए|रूपये|రూపాయలు/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1') // 40,000 -> 40000
    .replace(/(\d)(k|lakh|lac)\b/g, '$1 $2') // 40k -> 40 k
    .split(/[^\p{L}\p{M}\p{N}.]+/u)
    .filter(Boolean);
}

function valueOf(token) {
  if (/^\d+(\.\d+)?$/.test(token)) return Number(token);
  return WORD_NUMBERS[token];
}

/** Returns every amount found in the text, in order. */
export function findAmounts(text) {
  if (!text) return [];
  const tokens = tokenize(text);
  const amounts = [];
  for (let i = 0; i < tokens.length; i++) {
    let base = valueOf(tokens[i]);
    if (base === undefined) continue;
    let j = i + 1;
    // "chalis paanch" style compounds are rare; support "forty five" (40 + 5)
    const next = valueOf(tokens[j] ?? '');
    if (next !== undefined && base >= 20 && base % 10 === 0 && next < 10) {
      base += next;
      j++;
    }
    const mult = MULTIPLIERS[tokens[j]];
    if (mult) {
      amounts.push(Math.round(base * mult));
      i = j;
    } else if (/^\d{3,}$/.test(tokens[i])) {
      amounts.push(Number(tokens[i]));
    }
  }
  return amounts;
}

/** The single most likely money amount in a sentence (the largest), or null. */
export function parseAmount(text) {
  const all = findAmounts(text);
  return all.length ? Math.max(...all) : null;
}

/** Formats 32000 -> "₹32,000" (Indian grouping). */
export function formatRupees(n) {
  if (n == null || Number.isNaN(n)) return '';
  return '₹' + Number(n).toLocaleString('en-IN');
}
