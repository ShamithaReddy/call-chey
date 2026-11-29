import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeEcho } from '../src/callManager.js';

const L = (text) => ({ who: 'lakshmi', text });
const V = (text) => ({ who: 'vendor', text });

test('the looping call from the live run is detected as echo', () => {
  const lines = [
    L('नमस्ते, मैं लक्ष्मी बोल रही हूँ, Call Chey की तरफ़ से। क्या आपके पास एक मिनट बात करने का समय है?'),
    V('नमस्ते मैं लक्ष्मी बोल रही हूं callchey की तरफ़ से क्या आपके पास एक minute बात करने का समय है'),
    L('जी हाँ, बोलिए।'), V('जी हां बोलिए'),
    L('धन्यवाद। मैं एक customer की तरफ़'), V('धन्यवाद मैं एक customer की तरफ़ से'),
    L('धन्यवाद। मैं एक customer की'), V('धन्यवाद मैं एक customer की तरफ़ से बोल'),
  ];
  assert.equal(looksLikeEcho(lines), true);
});

test('a normal conversation is not echo', () => {
  const lines = [
    L('Namaskaram, is this Sri Sai Tent House?'), V('Avunu cheppandi'),
    L('Tent and catering for 50 people tomorrow evening. What is the total price?'),
    V('Plate ki 550, tent 8000, GST extra'), L('So 35,500 total?'), V('33,000 final'),
  ];
  assert.equal(looksLikeEcho(lines), false);
});
