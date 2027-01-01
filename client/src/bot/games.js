// The class games: two teams take turns, and the first with WIN points wins. They need no internet and no key.
import { KINDS, LETTERS, RIDDLES } from './gameList.js';

export const WIN = 5;
export const GAMES = { riddle: 'Riddles', tables: 'Number quiz', letters: 'Antakshari' };

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

/** 5 from "5-A", "Class 5-B" or "V-A". Smaller classes get easier numbers; an unknown one is taken as 3. */
export function gradeOf(className) {
  const digits = className.match(/\d+/)?.[0];
  if (digits) return Number(digits);
  // The last part is the section, and "5-C" must not become a hundred.
  const words = className.toLowerCase().split(/[\s-]+/);
  const roman = (words.length > 1 ? words.slice(0, -1) : words).map((w) => ROMAN[w]).find(Boolean);
  return roman ?? (/nursery|kg/i.test(className) ? 1 : 3);
}

const between = (low, high, random) => low + Math.floor(random() * (high - low + 1));
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The right number and three that are easy to take for it. */
function choices(right, near, random) {
  const wrong = [...new Set(near)].filter((n) => n > 0 && n !== right);
  for (let step = 1; wrong.length < 3; step++) for (const n of [right + step, right - step]) if (n > 0 && !wrong.includes(n)) wrong.push(n);
  return shuffle([right, ...shuffle(wrong, random).slice(0, 3)], random);
}

function numbers(grade, random) {
  if (grade <= 1) {
    const a = between(1, 10, random); const b = between(1, 9, random); const right = a + b;
    return { key: `${a}+${b}`, show: `${a} + ${b} = ?`, hi: `${a} और ${b} मिलाकर कितने?`, en: `What is ${a} plus ${b}?`, right, options: choices(right, [right + 1, right - 1, right + 2], random) };
  }
  const a = between(2, grade === 2 ? 5 : grade === 3 ? 10 : grade <= 5 ? 12 : 20, random); const b = between(2, 10, random); const right = a * b;
  return { key: `${a}x${b}`, show: `${a} × ${b} = ?`, hi: `${a} गुणा ${b} कितना होता है?`, en: `What is ${a} times ${b}?`, right, options: choices(right, [right + a, right - a, right + b, right - b, right + 10], random) };
}

/** A card of this list that was not seen yet. When all were seen it starts over. */
function fresh(list, game, used, random) {
  let left = list.map((_, i) => i).filter((i) => !used.has(`${game}${i}`));
  if (!left.length) { for (const key of [...used]) if (key.startsWith(game)) used.delete(key); left = list.map((_, i) => i); }
  const i = left[Math.floor(random() * left.length)];
  used.add(`${game}${i}`);
  return list[i];
}

/** One question. `show` is for the screen, `say` for the voice and the bubble, `answer` and `hint` come later. */
export function newRound(game, { lang = 'hi', grade = 3, used = new Set(), random = Math.random } = {}) {
  const pick = (hi, en) => (lang === 'hi' ? hi : en);
  if (game === 'tables') {
    let q = numbers(grade, random);
    for (let i = 0; i < 20 && used.has(q.key); i++) q = numbers(grade, random);
    used.add(q.key);
    return { show: q.show, say: { hi: q.hi, en: q.en }, options: q.options, right: q.right, answer: { hi: String(q.right), en: String(q.right) }, hint: null };
  }
  if (game === 'letters') {
    const [letter, kind, example] = fresh(LETTERS[lang], `letters-${lang}-`, used, random);
    const [hi, en] = KINDS[kind];
    return { letter, show: pick(hi, en), say: { hi: `अक्षर है ${letter}। ${letter} से ${hi}!`, en: `The letter is ${letter}. ${en} with ${letter}!` }, answer: { hi: example, en: example }, hint: null };
  }
  const [hi, en, answerHi, answerEn, hintHi, hintEn] = fresh(RIDDLES, 'riddle', used, random);
  return { show: pick(hi, en), say: { hi, en }, answer: { hi: answerHi, en: answerEn }, hint: { hi: hintHi, en: hintEn } };
}

export const newMatch = (game, settings) => ({ game, round: newRound(game, settings), turn: 0, points: [0, 0], hinted: false, result: null, picked: null, winner: null });

/** The team whose turn it is was right, or nobody knew. A round counts only once. */
export function mark(match, right, picked = null) {
  if (match.result !== null) return match;
  const points = match.points.map((n, team) => n + (right && team === match.turn ? 1 : 0));
  return { ...match, points, picked, result: right, winner: points[match.turn] >= WIN ? match.turn : null };
}

/** The next question, for the other team. After a win a new match begins, and the other team starts. */
export function nextRound(match, settings) {
  const turn = 1 - match.turn;
  return { ...newMatch(match.game, settings), turn, points: match.winner === null ? match.points : [0, 0] };
}
