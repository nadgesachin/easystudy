// Finds children's names in what a teacher says to the bot, in Hindi or English letters,
// so they can be taken out before the text leaves the school's server.

const HINDI = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', च: 'c', छ: 'c', ज: 'j', झ: 'j', ट: 't', ठ: 't', ड: 'd', ढ: 'd', त: 't', थ: 't', द: 'd', ध: 'd',
  न: 'n', ण: 'n', ञ: 'n', ङ: 'n', प: 'p', फ: 'p', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 's', ष: 's', स: 's', ह: 'h',
  इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', अ: 'a', आ: 'a',
  'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ा': 'a', 'ं': 'n', 'ृ': 'r',
};
const LATIN = [[/ee|ii|(?<=[^aeiou])y$/g, 'i'], [/oo/g, 'u'], [/a[iy](?!$)/g, 'e'], [/au|aw/g, 'o'], [/sh/g, 's'], [/ch/g, 'C'],
  [/ph|f/g, 'p'], [/([bdgjkt])h/g, '$1'], [/[cq]/g, 'k'], [/C/g, 'c'], [/w/g, 'v'], [/z/g, 'j'], [/x/g, 'ks'], [/a+/g, 'a']];

/** Roughly how a word sounds: "Aarav" and "आरव" give the same key. */
export function soundKey(word) {
  let key = word.normalize('NFD').toLowerCase();
  if (/[\u0900-\u097f]/.test(key)) key = [...key].map((c) => HINDI[c] ?? '').join('');
  else for (const [from, to] of LATIN) key = key.replace(from, to);
  // "a" is written in English but silent in Hindi letters, so it counts only at the ends.
  return key.replace(/(?<=.)a(?=.)/g, '').replace(/(.)\1+/g, '$1');
}

const WORD = /[\p{L}\p{M}]+/gu;

/** Phone numbers and email addresses, also with Hindi digits. */
export const hideContacts = (text) => text
  .replace(/\S+@\S+/g, '…')
  .replace(/(?<!\p{Nd})(?:\+?[9९][1१][\s-]?)?[6-9६-९]\p{Nd}{4}[\s-]?\p{Nd}{5}(?!\p{Nd})/gu, '…');

export function hideNames(text, names, replacement = 'एक बच्चा') {
  const keys = new Set(names.flatMap((n) => n.match(WORD) ?? []).filter((w) => w.length > 1).map(soundKey).filter((k) => k.length > 1));
  return text.replace(WORD, (word) => (keys.has(soundKey(word)) ? replacement : word));
}
