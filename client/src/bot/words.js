// Speech gives Hindi letters, teachers type Hindi in English letters, and everybody spells it differently:
// "nahi", "nhi", "nahin" and "नहीं" are one word. This turns each word into roughly how it sounds.

const HINDI = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', च: 'c', छ: 'c', ज: 'j', झ: 'j', ट: 't', ठ: 't', ड: 'd', ढ: 'd', त: 't', थ: 't', द: 'd', ध: 'd',
  न: 'n', ण: 'n', ञ: 'n', ङ: 'n', प: 'p', फ: 'p', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 's', ष: 's', स: 's', ह: 'h',
  इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', अ: 'a', आ: 'a', ऑ: 'o',
  'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ा': 'a', 'ॉ': 'o', 'ं': 'n', 'ृ': 'r',
};
const LATIN = [[/ee|ii|(?<=[^aeiou])y$/g, 'i'], [/oo/g, 'u'], [/ai(?!$)|ay(?=[^aeiou])/g, 'e'], [/au|aw/g, 'o'], [/sh/g, 's'], [/ch/g, 'C'],
  [/ph|f/g, 'p'], [/([bdgjkt])h/g, '$1'], [/[cq]/g, 'k'], [/C/g, 'c'], [/w/g, 'v'], [/z/g, 'j'], [/x/g, 'ks'], [/a+/g, 'a']];

export function sound(word) {
  let key = word.normalize('NFD').toLowerCase();
  // The dot at the end of "नहीं" or "में" is hardly heard and often left out.
  if (/[\u0900-\u097f]/.test(key)) key = [...key.replace(/ं$/, '')].map((c) => HINDI[c] ?? '').join('');
  else for (const [from, to] of LATIN) key = key.replace(from, to);
  // "a" is written in English but silent in Hindi letters, so it counts only at the ends.
  return key.replace(/(?<=.)a(?=.)/g, '').replace(/iy(?=.)/g, 'i').replace(/(.)\1+/g, '$1');
}

export const wordsOf = (text) => text.replace(/['’`]/g, '').match(/[\p{L}\p{M}]+|\p{Nd}+/gu) ?? [];
