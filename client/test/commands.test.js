import { test } from 'node:test';
import assert from 'node:assert/strict';
import { understand } from '../src/bot/commands.js';
import { line } from '../src/bot/lines.js';

const cases = {
  done: ['किसने होमवर्क किया', 'kisne homework kiya', 'who did homework?', 'होमवर्क करने वालों की लिस्ट, जिन्होंने पूरा किया', 'Who finished the homework'],
  rest: ['किसने होमवर्क नहीं किया?', 'kisne homework nahi kiya', "who didn't do homework", 'बाकी नाम दिखाओ', 'baki naam batao', 'Who did not do the homework'],
  hideRest: ['बाकी नाम छुपाओ', 'hide the names'],
  lucky: ['लकी चेक करो', 'lucky check', 'लकी नाम बताओ'],
  activity: ['एक्टिविटी दो', 'give an activity', 'सज़ा क्या मिलेगी', 'punishment do', 'एक्टिविटी बदलो'],
  praise: ['आरव की तारीफ़ करो', 'roll number 3 ki tareef karo', 'शाबाशी दो', 'praise roll 4'],
  homework: ['आज होमवर्क क्या है', 'homework kya tha', 'read the homework'],
  goal: ['लक्ष्य कितना हुआ', 'what is the reward'],
  joke: ['एक चुटकुला सुनाओ', 'tell me a joke'],
  previous: ['पिछला दिन दिखाओ', 'previous day'],
  next: ['अगला दिन'],
  stop: ['चुप हो जाओ', 'stop', 'बंद करो'],
  hello: ['नमस्ते', 'Hi!', 'hello'],
  chat: ['इंद्रधनुष में कितने रंग होते हैं', 'why is the sky blue', 'barish kaise hoti hai', 'नहीं, कुछ और बताओ', 'tum kaise ho', 'बारिश क्यों होती है'],
};

for (const [type, texts] of Object.entries(cases)) {
  test(`understands: ${type}`, () => { for (const t of texts) assert.equal(understand(t).type, type, t); });
}

test('an activity can name a roll number', () => {
  assert.deepEqual(understand('रोल नंबर 5 को एक्टिविटी दो'), { type: 'activity', rollNo: 5 });
  assert.deepEqual(understand('रोल नंबर १२ को एक्टिविटी दो'), { type: 'activity', rollNo: 12 });
});

test('praise can name a roll number', () => assert.deepEqual(understand('roll number 3 ki tareef karo'), { type: 'praise', rollNo: 3 }));

test('lines fill their blanks and do not repeat at once', () => {
  const { hi, en } = line('done', { n: 3, names: 'A, B' });
  assert.ok(![hi, en].some((words) => words.includes('{')));
  assert.match(hi, /[\u0900-\u097f]/);
  assert.doesNotMatch(en, /[\u0900-\u097f]/);
  const same = () => 0;
  assert.notEqual(line('joke', {}, same).en, line('joke', {}, same).en);
});

test('the show understands its own scenes', () => {
  for (const words of ['Which question was hard? stuck questions', 'किस सवाल में अटके?', 'kisko samajh nahi aaya']) assert.equal(understand(words).type, 'question', words);
  for (const words of ['show the kites', 'पतंग दिखाओ', 'patang dikhao']) assert.equal(understand(words).type, 'kites', words);
});
