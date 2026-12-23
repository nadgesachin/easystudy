import { useEffect, useState } from 'react';

export const canSpeak = 'speechSynthesis' in window;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

const CODE = { hi: 'hi-IN', en: 'en-IN' };
const voiceFor = (lang) => window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));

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

/** Speaks, then gives true. Gives false if something else was said or stopped it on the way. */
export async function say(text, { rate = 1, pitch = 1 } = {}) {
  hush();
  if (!canSpeak) return true;
  const mine = turn;
  const lang = /[\u0900-\u097f]/.test(text) ? 'hi' : 'en';
  for (const part of parts(text)) {
    if (turn !== mine) return false;
    await new Promise((done) => {
      const utterance = new SpeechSynthesisUtterance(part);
      const voice = voiceFor(lang);
      if (voice) utterance.voice = voice;
      Object.assign(utterance, { lang: CODE[lang], rate, pitch, onend: done, onerror: done });
      // Some devices never report the end. Do not leave the bot "talking" for ever.
      setTimeout(done, 4000 + part.length * 150);
      window.speechSynthesis.speak(utterance);
    });
  }
  return turn === mine;
}

/** False once the device has told us its voices and none of them speaks this language. */
export function useHasVoice(lang) {
  const [has, setHas] = useState(true);
  useEffect(() => {
    if (!canSpeak) { setHas(false); return undefined; }
    const check = () => setHas(!window.speechSynthesis.getVoices().length || Boolean(voiceFor(lang)));
    check();
    window.speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', check);
  }, [lang]);
  return has;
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
