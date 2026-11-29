import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptySlots, mergeSlots, missingFields, nextQuestion, readBackText, searchQuery } from '../src/slots.js';

test('catering needs headcount and food', () => {
  const s = mergeSlots(emptySlots(), { service: 'tent and catering', category: 'catering', when: 'tomorrow evening', area: 'Kukatpally' });
  assert.deepEqual(missingFields(s), ['headcount', 'food', 'budget']);
  assert.equal(nextQuestion(s).field, 'headcount');
});

test('plumber needs service, when, area, then budget is asked last', () => {
  const s = mergeSlots(emptySlots(), { service: 'plumber', category: 'plumber', when: 'tomorrow morning', area: 'Miyapur' });
  assert.deepEqual(missingFields(s), ['budget']);
  assert.match(nextQuestion(s).question, /budget/);
  const none = mergeSlots(s, { noBudget: true });
  assert.deepEqual(missingFields(none), []);
  assert.match(readBackText(none), /no fixed budget/);
  const later = mergeSlots(none, { budget: '5000' });
  assert.equal(later.noBudget, false);
});

test('category comes from the words, so catering always asks headcount and food', () => {
  const s = mergeSlots(emptySlots(), { service: 'catering', category: 'other', when: 'tomorrow night', area: 'Kukatpally' });
  assert.equal(s.category, 'catering');
  assert.deepEqual(missingFields(s), ['headcount', 'food', 'budget']);
  assert.equal(mergeSlots(emptySlots(), { service: 'tent and catering', category: 'tent' }).category, 'catering');
  assert.equal(mergeSlots(emptySlots(), { service: 'house shifting' }).category, 'tempo');
});

test('correction changes only one field and never wipes others', () => {
  const s = mergeSlots(emptySlots(), { service: 'tent', category: 'tent', when: 'tomorrow', area: 'Kukatpally', headcount: 50 });
  const fixed = mergeSlots(s, { headcount: '60', area: null, when: '' });
  assert.equal(fixed.headcount, 60);
  assert.equal(fixed.area, 'Kukatpally');
  assert.equal(fixed.when, 'tomorrow');
});

test('unknown category falls back to other; food normalised', () => {
  const s = mergeSlots(emptySlots(), { service: 'cook', category: 'chef', food: 'Non-Veg' });
  assert.equal(s.category, 'other');
  assert.equal(s.food, 'nonveg');
});

test('read-back reads naturally', () => {
  const s = mergeSlots(emptySlots(), {
    service: 'tent and catering', category: 'catering', food: 'veg', headcount: 50,
    when: 'tomorrow evening', area: 'Kukatpally', budget: 40000,
  });
  assert.equal(readBackText(s), 'veg tent and catering for 50 people, tomorrow evening, Kukatpally, under ₹40,000');
  assert.equal(searchQuery(s), 'caterers near Kukatpally');
});
