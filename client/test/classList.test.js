import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readClassList, TEMPLATE, readTeachers } from '../src/classList.js';

test('the template reads back without problems', () => {
  const { students, problems } = readClassList(TEMPLATE);
  assert.deepEqual(problems, []);
  assert.deepEqual(students[0], { rollNo: 1, name: 'Aarav Patel', parents: [{ relation: 'mother', name: 'Neha Patel' }, { relation: 'father', name: 'Raj Patel' }] });
  assert.deepEqual(students[1].parents, [{ relation: 'guardian', name: 'Sunita Varli' }]);
});

test('cells pasted from Excel, with Hindi headings in another order', () => {
  const { students, problems } = readClassList('नाम\tरोल नंबर\tपिता का नाम\r\nआरव पटेल\t१२\tराज\r\n\r\n');
  assert.deepEqual(problems, []);
  assert.deepEqual(students, [{ rollNo: 12, name: 'आरव पटेल', parents: [{ relation: 'father', name: 'राज' }] }]);
});

test('no heading row, and quoted names with commas', () => {
  assert.deepEqual(readClassList('3,"Patel, Aarav",Neha').students, [{ rollNo: 3, name: 'Patel, Aarav', parents: [{ relation: 'mother', name: 'Neha' }] }]);
});

test('mistakes are named with their row', () => {
  const { problems } = readClassList('Roll,Student\n1,A\n1,B\nx,C\n4,');
  assert.equal(problems.length, 3);
  assert.match(problems[0], /Row 3.*row 2/);
  assert.match(problems[1], /Row 4/);
  assert.match(problems[2], /Row 5/);
  assert.deepEqual(readClassList('  \n').students, []);
});

test('teacher names are read with or without an email', () => {
  assert.deepEqual(readTeachers('Priya Patel\n\nRamesh Joshi\tramesh@example.com\nआशा, asha@x.in\nonly@mail.in'), [
    { name: 'Priya Patel', email: '' }, { name: 'Ramesh Joshi', email: 'ramesh@example.com' }, { name: 'आशा', email: 'asha@x.in' },
  ]);
});
