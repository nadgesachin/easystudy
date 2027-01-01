import { test } from 'node:test';
import assert from 'node:assert/strict';

const spoken = [];
const speechSynthesis = { getVoices: () => [], cancel() {}, speak(u) { spoken.push([u.rate, u.pitch]); u.onstart(); u.onend(); } };
globalThis.window = { speechSynthesis, addEventListener() {} };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const { say } = await import('../src/bot/speech.js');

test('a parent hears the homework in a calm voice, and only Copy Bhai sounds like a cartoon', async () => {
  await say('Page 42', { rate: 0.9, pitch: 1 });
  await say('Hello class');
  assert.deepEqual(spoken, [[0.9, 1], [0.95, 1.25]]);
});
