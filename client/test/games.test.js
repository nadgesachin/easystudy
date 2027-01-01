import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, LETTERS, RIDDLES } from '../src/bot/gameList.js';
import { gradeOf, mark, newMatch, newRound, nextRound, WIN } from '../src/bot/games.js';
import { line } from '../src/bot/lines.js';

const hindi = /[\u0900-\u097f]/;

test('the class name gives the level of the sums', () => {
  for (const [name, grade] of [['5-A', 5], ['Class 10-B', 10], ['V-A', 5], ['VIII-C', 8], ['5-C', 5], ['UKG-A', 1], ['Rose-C', 3], ['Rose', 3]]) assert.equal(gradeOf(name), grade, name);
});

test('every sum has four different answers and one is right', () => {
  for (const grade of [1, 2, 3, 5, 8]) {
    for (let i = 0; i < 300; i++) {
      const { show, options, right } = newRound('tables', { grade });
      const [, a, sign, b] = show.match(/^(\d+) ([+×]) (\d+) = \?$/);
      assert.equal(right, sign === '+' ? a * 1 + b * 1 : a * b);
      assert.equal(sign === '+', grade === 1);
      assert.equal(new Set(options).size, 4, show);
      assert.ok(options.includes(right) && options.every((n) => n > 0));
    }
  }
});

test('the lists are complete, and every example begins with its letter', () => {
  for (const r of RIDDLES) { assert.equal(r.length, 6); r.forEach((words, i) => assert.equal(hindi.test(words), i % 2 === 0, words)); }
  for (const list of Object.values(LETTERS)) for (const [letter, kind, example] of list) { assert.ok(KINDS[kind], kind); assert.ok(example.startsWith(letter), `${letter} ${example}`); }
});

test('no riddle or letter comes twice before all were seen', () => {
  for (const [game, size] of [['riddle', RIDDLES.length], ['letters', LETTERS.hi.length]]) {
    const used = new Set();
    const seen = new Set(Array.from({ length: size }, () => newRound(game, { used }).say.hi));
    assert.equal(seen.size, size, game);
    assert.ok(newRound(game, { used }).say.hi);
  }
});

test('teams take turns, a round counts once, and the first with enough points wins', () => {
  let m = newMatch('tables');
  m = mark(m, true);
  assert.deepEqual([m.points, m.winner], [[1, 0], null]);
  assert.equal(mark(m, true), m);
  m = mark(nextRound(m), false);
  assert.deepEqual([m.points, m.turn], [[1, 0], 1]);
  while (m.winner === null) { m = nextRound(m); m = mark(m, m.turn === 0); }
  assert.deepEqual([m.points, m.winner], [[WIN, 0], 0]);
  m = nextRound(m);
  assert.deepEqual([m.points, m.turn, m.winner, m.result], [[0, 0], 1, null, null]);
});

test('the lines of the games leave no blank', () => {
  const values = { teamHi: 'लाल', teamEn: 'Red', askHi: 'क', askEn: 'a', answerHi: 'ख', answerEn: 'b', hintHi: 'ग', hintEn: 'c' };
  for (const name of ['games', 'turn', 'hint', 'noHint', 'right', 'rightWord', 'wrong', 'wrongWord', 'wins']) { const { hi, en } = line(name, values); assert.doesNotMatch(hi + en, /[{}]/); assert.doesNotMatch(en, hindi); }
});
