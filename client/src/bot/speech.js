import { useCallback, useEffect, useState } from 'react';
import { bestVoice, readSettings, SPEEDS, voicesFor } from './voices.js';

export const canSpeak = 'speechSynthesis' in window;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

const CODE = { hi: 'hi-IN', en: 'en-IN' };
const PITCH = 1.25; // Copy Bhai's own

// Voices that gave an error. Many come over the internet, so they get a new chance when it is back.
const failed = new Set();
window.addEventListener('online', () => failed.clear());
const state = () => ({ online: navigator.onLine !== false, failed });
const allVoices = () => (canSpeak ? window.speechSynthesis.getVoices() : []);

const KEYS = { lang: 'bot-voice', speed: 'bot-speed', hi: 'bot-voice-hi', en: 'bot-voice-en' };
let settings;
try { settings = readSettings(Object.fromEntries(Object.values(KEYS).map((key) => [key, localStorage.getItem(key)]))); } catch { settings = readSettings({}); }

/** The bot's voice on this device: language, speed and the voice picked for each language. */
export function useVoiceSettings() {
  const [now, setNow] = useState(settings);
  const change = useCallback((next) => {
    settings = { ...settings, ...next };
    setNow(settings);
    // In a private window it holds for this visit only.
    try { for (const [name, value] of Object.entries(next)) { if (value) localStorage.setItem(KEYS[name], value); else localStorage.removeItem(KEYS[name]); } } catch { /* nothing to keep it in */ }
  }, []);
  return [now, change];
}

let turn = 0;
export function hush() {
  turn += 1;
  if (canSpeak) window.speechSynthesis.cancel();
}

/** Browsers stop in the middle of long speech, so it is spoken in short parts. */
export function parts(text, max = 140) {
  const out = [];
  for (const piece of text.match(/[^।.!?,;:]+[।.!?,;:]*\s*/g) ?? [text]) {
    if (out.length && (out.at(-1) + piece).length <= max) out[out.length - 1] += piece;
    else out.push(piece);
  }
  return out.map((p) => p.trim()).filter(Boolean);
}

/** Says one part. Gives '' when it went well, 'late' when the device never answered, or the browser's error. */
function utter(part, lang, voice, { rate, pitch }) {
  return new Promise((resolve) => {
    let started = false;
    const utterance = new SpeechSynthesisUtterance(part);
    if (voice) utterance.voice = voice;
    Object.assign(utterance, {
      lang: voice?.lang ?? CODE[lang], rate, pitch, onstart: () => { started = true; }, onend: () => resolve(''), onerror: (e) => resolve(e.error || 'failed'),
    });
    // Some devices never report the end. Do not leave the bot "talking" for ever.
    setTimeout(() => resolve(started ? '' : 'late'), 4000 + part.length * 150 / rate);
    window.speechSynthesis.speak(utterance);
  });
}

// Stopped by us, or the browser waits for a first tap: the voice itself is fine.
const NOT_THE_VOICE = ['', 'canceled', 'interrupted', 'not-allowed'];
let onTrouble = () => {};

/**
 * Speaks, then gives true. Gives false if something else was said or stopped it on the way.
 * It is Copy Bhai unless another rate and pitch are given, as for a parent who has the homework read out.
 */
export async function say(text, { rate = SPEEDS[settings.speed], pitch = PITCH } = {}) {
  hush();
  if (!canSpeak) return true;
  const mine = turn;
  const lang = /[\u0900-\u097f]/.test(text) ? 'hi' : 'en';
  const choose = () => bestVoice(allVoices(), lang, settings[lang], state());
  let trouble = false;
  for (const part of parts(text)) {
    if (turn !== mine) return false;
    const voice = choose();
    let error = await utter(part, lang, voice, { rate, pitch });
    if (turn !== mine) return false;
    if (!NOT_THE_VOICE.includes(error) && voice) {
      failed.add(voice.voiceURI);
      const next = choose();
      // A late voice may still begin, so it is stopped before another one says the same.
      if (next && !failed.has(next.voiceURI)) { window.speechSynthesis.cancel(); error = await utter(part, lang, next, { rate, pitch }); if (turn !== mine) return false; }
    }
    if (!NOT_THE_VOICE.includes(error)) { trouble = true; break; }
  }
  onTrouble(trouble);
  return turn === mine;
}

/** The device's voices: { known, hi, en, trouble }, best first. `trouble` says that the last words could not be spoken. */
export function useVoices() {
  const [voices, setVoices] = useState({ known: !canSpeak, hi: [], en: [] });
  const [trouble, setTrouble] = useState(false);
  useEffect(() => {
    onTrouble = setTrouble;
    if (!canSpeak) return undefined;
    const check = (late) => {
      const all = allVoices();
      setVoices({ known: late === true || all.length > 0, hi: voicesFor(all, 'hi', state()), en: voicesFor(all, 'en', state()) });
    };
    check();
    // The list often comes a moment later. A device that has given none by then has none.
    const timer = setTimeout(() => check(true), 5000);
    window.speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => { onTrouble = () => {}; clearTimeout(timer); window.speechSynthesis.removeEventListener?.('voiceschanged', check); };
  }, []);
  return { ...voices, trouble };
}

/** Listens to one sentence. Returns { heard, stop }; heard gives '' if nothing was understood. */
export function listen(lang) {
  const recognition = new Recognition();
  Object.assign(recognition, { lang: CODE[lang], interimResults: false, maxAlternatives: 1 });
  const heard = new Promise((resolve, reject) => {
    recognition.onresult = (e) => resolve(e.results[0][0].transcript);
    recognition.onerror = (e) => (['no-speech', 'aborted'].includes(e.error) ? resolve('') : reject(new Error(e.error)));
    recognition.onend = () => resolve('');
  });
  recognition.start();
  return { heard, stop: () => recognition.abort() };
}
