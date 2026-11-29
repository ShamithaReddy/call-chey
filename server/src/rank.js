// Orders vendor results the way a sensible person would read them.
import { formatRupees } from './numbers.js';

function byPriceThenRatingThenDistance(a, b) {
  if (a.quote.totalPrice !== b.quote.totalPrice) return a.quote.totalPrice - b.quote.totalPrice;
  if ((b.vendor.rating ?? 0) !== (a.vendor.rating ?? 0)) return (b.vendor.rating ?? 0) - (a.vendor.rating ?? 0);
  return (a.vendor.distanceKm ?? 99) - (b.vendor.distanceKm ?? 99);
}

/**
 * @param {Array<{vendor, quote, uiStatus}>} entries  one per vendor called
 * @param {number|null} budget
 * @returns {{ ranked, alternatives, others, summary }}
 */
export function rankResults(entries, budget = null) {
  const quoted = entries.filter((e) => e.quote?.outcome === 'quoted' && e.quote.totalPrice);
  const withinBudget = quoted.filter((e) => !budget || e.quote.totalPrice <= budget).sort(byPriceThenRatingThenDistance);
  const overBudget = quoted.filter((e) => budget && e.quote.totalPrice > budget).sort(byPriceThenRatingThenDistance);
  const alternatives = entries.filter((e) => e.quote?.outcome === 'alt_offer');
  const others = entries.filter((e) => !quoted.includes(e) && !alternatives.includes(e));

  const ranked = [...withinBudget, ...overBudget].map((e) => ({ ...e, overBudget: Boolean(budget && e.quote.totalPrice > budget) }));
  return { ranked, alternatives, others, summary: summaryText(ranked, entries.length) };
}

export function priceText(quote) {
  if (!quote?.totalPrice) return 'no fixed price';
  const extras = quote.excludes?.length ? ` plus ${quote.excludes.join(' and ')}` : '';
  return `${formatRupees(quote.totalPrice)}${extras}`;
}

/** English summary; it gets translated before it's spoken. */
export function summaryText(ranked, calledCount) {
  if (!ranked.length) {
    return `I called ${calledCount} vendors but nobody gave a clear price. Should I try 3 more?`;
  }
  const top = ranked[0];
  const parts = [`${ranked.length} of ${calledCount} vendors gave a price.`];
  let line = `Cheapest is ${top.vendor.name} at ${priceText(top.quote)}`;
  if (top.quote.includes?.length) line += `, including ${top.quote.includes.slice(0, 2).join(' and ')}`;
  if (top.quote.catch) line += `, but ${top.quote.catch}`;
  parts.push(`${line}.`);
  if (top.overBudget) parts.push('All prices are above your budget.');
  parts.push(ranked.length > 1 ? 'Which one should I book?' : 'Should I book it?');
  return parts.join(' ');
}
