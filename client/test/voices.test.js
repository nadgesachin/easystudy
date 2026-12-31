import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestVoice, locale, readSettings, spokenIn, voicesFor } from '../src/bot/voices.js';

const voice = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });
const lekha = voice('Lekha', 'hi-IN');
const madhur = voice('Microsoft Madhur Online (Natural) - Hindi (India)', 'hi-IN', false);
const swara = voice('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false);
const samantha = voice('Samantha', 'en-US');
const rishi = voice('Rishi', 'en-IN');
const list = [samantha, lekha, swara, madhur, rishi];

test('every way of writing a language is understood', () => {
  for (const tag of ['hi-IN', 'hi_IN', 'hi_in', 'hin-IND-f000']) assert.deepEqual(locale(tag), { lang: 'hi', region: 'in' }, tag);
  assert.deepEqual(locale('hi'), { lang: 'hi', region: '' });
  assert.equal(voicesFor([voice('Hiligaynon', 'hil-PH')], 'hi').length, 0);
});

test('the best voice comes first: natural, Indian, and a boy like Copy Bhai', () => {
  assert.deepEqual(voicesFor(list, 'hi'), [madhur, swara, lekha]);
  assert.deepEqual(voicesFor(list, 'en'), [rishi, samantha]);
  assert.equal(voicesFor([voice('eSpeak Hindi', 'hi-IN'), lekha], 'hi')[0], lekha);
  assert.ok(!/\b(male)\b/.test('female'));
});

test('without internet, or after an error, another voice takes over', () => {
  assert.equal(bestVoice(list, 'hi', null, { online: false }), lekha);
  assert.equal(bestVoice(list, 'hi', madhur.voiceURI, { online: false }), lekha);
  assert.equal(bestVoice(list, 'hi', madhur.voiceURI, { failed: new Set([madhur.voiceURI]) }), swara);
  assert.equal(bestVoice([swara], 'hi', null, { online: false }), swara, 'the only one is still tried');
});

test('the chosen voice is used, and a missing one is no problem', () => {
  assert.equal(bestVoice(list, 'hi', lekha.voiceURI), lekha);
  assert.equal(bestVoice(list, 'hi', 'gone'), madhur);
  assert.equal(bestVoice([rishi], 'hi', null), null);
});

test('without a voice for the language, the bot speaks the other one', () => {
  assert.equal(spokenIn('hi', { known: true, hi: [], en: [rishi] }), 'en');
  assert.equal(spokenIn('en', { known: true, hi: [lekha], en: [] }), 'hi');
  assert.equal(spokenIn('hi', { known: true, hi: [], en: [] }), 'hi');
  assert.equal(spokenIn('hi', { known: false, hi: [], en: [] }), 'hi');
});

test('settings from this device, with nonsense left out', () => {
  assert.deepEqual(readSettings({}), { lang: 'hi', speed: 'normal', hi: null, en: null });
  assert.deepEqual(readSettings({ 'bot-voice': 'en', 'bot-speed': 'fast', 'bot-voice-en': 'Rishi' }), { lang: 'en', speed: 'fast', hi: null, en: 'Rishi' });
  assert.equal(readSettings({ 'bot-speed': 'constructor' }).speed, 'normal');
});
