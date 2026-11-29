import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, findAmounts, formatRupees } from '../src/numbers.js';

test('digits and Indian commas', () => {
  assert.equal(parseAmount('budget 40000'), 40000);
  assert.equal(parseAmount('total 1,50,000 rupees'), 150000);
  assert.equal(parseAmount('₹32,000 with plates'), 32000);
});

test('English words and k / lakh', () => {
  assert.equal(parseAmount('under 40 thousand'), 40000);
  assert.equal(parseAmount('around 40k'), 40000);
  assert.equal(parseAmount('1.5 lakh'), 150000);
  assert.equal(parseAmount('forty five thousand'), 45000);
});

test('Hindi', () => {
  assert.equal(parseAmount('chalis hazaar tak'), 40000);
  assert.equal(parseAmount('dedh lakh'), 150000);
  assert.equal(parseAmount('paintees hazar'), 35000);
});

test('Telugu', () => {
  assert.equal(parseAmount('budget nalabhai velu lopu'), 40000);
  assert.equal(parseAmount('okka laksha'), 100000);
  assert.equal(parseAmount('muppai rendu velu'), 32000);
});

test('headcount alone is not money', () => {
  assert.equal(parseAmount('50 mandiki tent kavali'), null);
  assert.deepEqual(findAmounts('repu sayantram 50 mandiki'), []);
});

test('mixed sentence picks the money', () => {
  assert.equal(parseAmount('Repu sayantram Kukatpally lo 50 mandiki tent, budget 40 thousand lopu'), 40000);
});

test('Devanagari and Telugu script (live transcripts)', () => {
  assert.equal(parseAmount('चालीस हज़ार रुपये'), 40000);
  assert.equal(parseAmount('३३,००० final'), 33000);
  assert.equal(parseAmount('डेढ़ लाख'), 150000);
  assert.equal(parseAmount('40 వేలు అవుతుంది'), 40000);
});

test('formatting', () => {
  assert.equal(formatRupees(150000), '₹1,50,000');
  assert.equal(formatRupees(null), '');
});
