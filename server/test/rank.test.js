import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankResults, priceText } from '../src/rank.js';

const v = (id, rating, distanceKm) => ({ id, name: `Vendor ${id}`, rating, distanceKm });
const q = (outcome, totalPrice, extra = {}) => ({ outcome, totalPrice, includes: [], excludes: [], ...extra });

test('within budget first, cheapest first, then over budget', () => {
  const { ranked } = rankResults(
    [
      { vendor: v('a', 4.0, 1), quote: q('quoted', 45000) },
      { vendor: v('b', 4.0, 1), quote: q('quoted', 35000) },
      { vendor: v('c', 4.0, 1), quote: q('quoted', 32000) },
    ],
    40000,
  );
  assert.deepEqual(ranked.map((e) => e.vendor.id), ['c', 'b', 'a']);
  assert.equal(ranked[2].overBudget, true);
});

test('ties broken by rating then distance', () => {
  const { ranked } = rankResults(
    [
      { vendor: v('far', 4.5, 9), quote: q('quoted', 30000) },
      { vendor: v('low', 3.9, 1), quote: q('quoted', 30000) },
      { vendor: v('near', 4.5, 2), quote: q('quoted', 30000) },
    ],
    null,
  );
  assert.deepEqual(ranked.map((e) => e.vendor.id), ['near', 'far', 'low']);
});

test('alternatives and no-price vendors are kept apart', () => {
  const r = rankResults(
    [
      { vendor: v('a', 4, 1), quote: q('alt_offer', 28000, { altOffer: '40 people only' }) },
      { vendor: v('b', 4, 1), quote: q('no_fixed_price', null) },
      { vendor: v('c', 4, 1), quote: null, uiStatus: 'no_answer' },
    ],
    40000,
  );
  assert.equal(r.ranked.length, 0);
  assert.equal(r.alternatives.length, 1);
  assert.equal(r.others.length, 2);
  assert.match(r.summary, /nobody gave a clear price/);
});

test('summary mentions the cheapest and its catch', () => {
  const { summary } = rankResults(
    [{ vendor: v('a', 4, 1), quote: q('quoted', 32000, { includes: ['plates'], catch: 'setup only by 6 pm' }) }],
    40000,
  );
  assert.match(summary, /Vendor a at ₹32,000, including plates, but setup only by 6 pm/);
  assert.equal(priceText(q('quoted', 32000, { excludes: ['GST'] })), '₹32,000 plus GST');
});
