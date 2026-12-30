import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  Access, Challenge, Change, ClassRoom, Homework, HomeworkFile, LuckyCheck, Notice, PagePhoto, Parent, photoEnd, School, SignOff, Student, SupportCase, User,
} from './models.js';
import { addDays, closesAt, isSunday, nextSchoolDay, today } from './dates.js';
import { syncSchools } from './schools/source.js';

// A demo on the internet sets its own, because this one is printed in the README.
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'easystudy123';

const NAMES = ['Aarav Patel', 'Ananya Rathod', 'Bhavya Solanki', 'Chirag Desai', 'Diya Varli', 'Farhan Shaikh',
  'Gauri Dhodi', 'Harsh Parmar', 'Isha Halpati', 'Jay Kokna', 'Kavya Joshi', 'Laksh Mahla', 'Meera Dubla',
  'Nikhil Thakar', 'Ojas Bhoya', 'Pooja Gavit', 'Rohan Kamli', 'Saanvi Nair', 'Tanvi Pawar', 'Yash Chauhan'];
const WORK = {
  Maths: ['Page 42, questions 1 to 5', 'Write the tables of 7 and 8', '6 division sums', 'Page 45, questions 2 to 8'],
  Hindi: ['Write 10 lines on "My village"', 'Hard words of lesson 6', 'Learn the poem by heart', 'Lesson 7, questions 1 to 4'],
  English: ['Read lesson 5 and write 5 new words', 'Write 5 sentences about your school', 'Learn the poem', 'Exercise B, page 31'],
};
const SUBJECTS = Object.keys(WORK);
const ASK = { Maths: 'Ask your child to say one table aloud', Hindi: 'Ask what the lesson was about', English: 'Ask for the meaning of two new words' };

/** Repeatable random numbers, so the demo looks the same every time. */
function randomFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Replaces everything in the database with dummy data. */
export async function seed() {
  // Other apps also have collections called "schools" and "users". Never empty theirs.
  const { name } = mongoose.connection;
  if (!/^(easystudy|test)/.test(name)) throw new Error(`Refusing to erase database "${name}": its name must start with "easystudy"`);
  // A database where real people have accounts is never emptied, whatever it is called.
  if (await User.exists({ email: { $not: /@demo\.test$/ } })) throw new Error('Refusing to erase: this database has real accounts');
  const all = [Access, Challenge, Change, ClassRoom, Homework, HomeworkFile, LuckyCheck, Notice, PagePhoto, Parent, School, SignOff, Student, SupportCase, User];
  await Promise.all(all.map((m) => m.deleteMany({})));
  await Promise.all(all.map((m) => m.init()));
  // The dummy data needs schools even when the portal cannot be reached.
  await syncSchools().catch(() => syncSchools({ builtIn: true }));
  const [school, other] = await School.find().sort('code');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [, teacher, otherTeacher] = await User.create([
    { name: 'Demo Admin', email: 'admin@demo.test', role: 'admin', passwordHash },
    { name: 'Priya Ma’am', email: 'teacher@demo.test', role: 'teacher', school: school._id, passwordHash },
    { name: 'Ramesh Sir', email: 'teacher2@demo.test', role: 'teacher', school: other._id, passwordHash },
  ]);
  const [room, otherRoom] = await ClassRoom.create([
    { school: school._id, grade: '5', section: 'A', teacher: teacher._id, photos: true },
    { school: other._id, grade: '4', section: 'B', teacher: otherTeacher._id },
  ]);
  const students = await Student.create(NAMES.map((name, i) => ({ classroom: room._id, name, rollNo: i + 1 })));
  await Student.create(NAMES.slice(0, 6).map((name, i) => ({ classroom: otherRoom._id, name: `${name.split(' ')[0]} (4-B)`, rollNo: i + 1 })));
  await Parent.create(students.map((s, i) => ({
    name: `${s.name.split(' ')[1]} ${i % 2 ? 'ji (papa)' : 'ji (mummy)'}`, relation: i % 2 ? 'father' : 'mother', students: [s._id],
  })));

  // Two weeks of past homework, plus today's homework that is still open.
  const dues = [];
  for (let d = addDays(today(), -13); d <= today(); d = addDays(d, 1)) if (!isSunday(d)) dues.push(d);
  dues.push(nextSchoolDay(today()));
  const homework = await Homework.create(dues.flatMap((dueOn, n) => {
    let given = addDays(dueOn, -1);
    if (isSunday(given)) given = addDays(given, -1);
    return SUBJECTS.map((subject) => ({ classroom: room._id, subject, title: WORK[subject][n % 4], minutes: 8, ask: ASK[subject], assignedOn: given, dueOn }));
  }));

  const random = randomFrom(7);
  const effort = students.map((_, i) => ([3, 11].includes(i) ? 0.35 : 0.9));
  const signOffs = [];
  for (const dueOn of dues.filter((d) => d <= today())) {
    const items = homework.filter((h) => h.dueOn === dueOn);
    let question = 0;
    students.forEach((s, i) => {
      if (random() < 0.05) return; // the parent forgot to sign
      const finished = random() < effort[i];
      const missedOne = Math.floor(random() * items.length);
      items.forEach((h, k) => {
        const done = finished || k !== missedOne;
        const reason = done ? null : random() < 0.6 ? 'not_understood' : 'other';
        signOffs.push({
          homework: h._id, student: s._id, via: 'dummy',
          signedAt: new Date(closesAt(dueOn).getTime() - (9 + random() * 3) * 3600000),
          answer: done ? (random() < 0.8 ? 'self' : 'helped') : 'not_done',
          ...(reason && { reason }),
          ...(reason === 'not_understood' && { stuck: `Question ${[3, 5][(question += 1) % 2]}`, ...(dueOn < addDays(today(), -2) && { explainedAt: closesAt(dueOn) }) }),
        });
      });
    });
  }
  await SignOff.insertMany(signOffs);
  // Some parents added a photo of the page for the last day the teacher checks. The page is a drawing.
  const maths = homework.filter((h) => h.subject === 'Maths' && h.dueOn <= today()).at(-1);
  const data = await readFile(new URL('./demo-page.jpg', import.meta.url));
  const did = signOffs.filter((s) => s.homework.equals(maths._id) && s.answer !== 'not_done').slice(0, 5);
  await PagePhoto.create(did.map((s) => ({ homework: maths._id, student: s.student, classroom: room._id, data, size: data.length, expiresAt: photoEnd(maths.dueOn) })));
  return { students: students.length, homework: homework.length, signOffs: signOffs.length };
}
