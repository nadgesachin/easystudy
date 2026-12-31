// Which of the device's voices the bot should use. Nothing here touches the browser, so it can be tested.

export const SPEEDS = { slow: 0.75, normal: 0.95, fast: 1.2 };

/** Browsers write one language in many ways: hi-IN, hi_IN, hin-IND-f000. */
export function locale(tag) {
  const [lang, region = ''] = tag.toLowerCase().split(/[-_]/);
  return { lang: { hin: 'hi', eng: 'en' }[lang] ?? lang, region: { ind: 'in', gbr: 'gb', usa: 'us' }[region] ?? region };
}

const POINTS = [
  [/natural|neural|premium/i, 40],
  [/google|enhanced/i, 20],
  // Copy Bhai speaks of himself as a boy, so of two equal voices a male one fits better.
  [/\b(male|madhur|hemant|neel|prabhat|rishi|ravi)\b/i, 5],
  [/espeak|compact/i, -40],
];

function points(voice, { online, failed }) {
  const { region } = locale(voice.lang);
  let sum = { in: 100, gb: 30 }[region] ?? 0;
  for (const [name, n] of POINTS) if (name.test(voice.name)) sum += n;
  if (!online && !voice.localService) sum -= 500;
  if (failed.has(voice.voiceURI)) sum -= 1000;
  return sum;
}

/** The voices of this language, best first. One that needs the internet, or that just failed, goes to the end. */
export function voicesFor(list, lang, { online = true, failed = new Set() } = {}) {
  const state = { online, failed };
  return list.filter((v) => locale(v.lang).lang === lang)
    .map((voice) => ({ voice, sum: points(voice, state) }))
    .sort((a, b) => b.sum - a.sum)
    .map(({ voice }) => voice);
}

/** The chosen voice while it can be used, otherwise the best one. */
export function bestVoice(list, lang, chosen, state = {}) {
  const voices = voicesFor(list, lang, state);
  const own = voices.find((v) => v.voiceURI === chosen);
  const usable = own && !state.failed?.has(own.voiceURI) && (state.online !== false || own.localService);
  return (usable ? own : voices[0]) ?? null;
}

/**
 * The language to speak in. Without a Hindi voice the bot says its lines in English instead of staying silent, and the other
 * way round. `known` is false while the device has not listed its voices yet.
 */
export function spokenIn(wanted, { known, hi, en }) {
  const has = { hi: hi.length > 0, en: en.length > 0 };
  const other = wanted === 'hi' ? 'en' : 'hi';
  return known && !has[wanted] && has[other] ? other : wanted;
}

/** What was kept on this device, with anything unknown left out. */
export function readSettings(kept) {
  const lang = kept['bot-voice'] === 'en' ? 'en' : 'hi';
  const speed = Object.hasOwn(SPEEDS, kept['bot-speed'] ?? '') ? kept['bot-speed'] : 'normal';
  return { lang, speed, hi: kept['bot-voice-hi'] ?? null, en: kept['bot-voice-en'] ?? null };
}
