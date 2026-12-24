// Reads a class list copied from Excel or saved as CSV.
// Columns: Roll, Student, Mother, Father, Guardian. Without a heading row this order is used.
const COLUMNS = {
  rollNo: ['roll', 'rollno', 'rollnumber', 'no', 'srno', 'रोल', 'रोलनंबर', 'क्रमांक'],
  name: ['student', 'studentname', 'name', 'child', 'नाम', 'बच्चा', 'बच्चेकानाम', 'विद्यार्थी', 'विद्यार्थीकानाम'],
  mother: ['mother', 'mothername', 'mothersname', 'माता', 'माँ', 'मां', 'माताकानाम'],
  father: ['father', 'fathername', 'fathersname', 'पिता', 'पिताकानाम'],
  guardian: ['guardian', 'guardianname', 'guardiansname', 'अभिभावक', 'अभिभावककानाम'],
};
const RELATIONS = ['mother', 'father', 'guardian'];
export const TEMPLATE = '\ufeffRoll,Student,Mother,Father,Guardian\r\n1,Aarav Patel,Neha Patel,Raj Patel,\r\n2,Diya Varli,,,Sunita Varli\r\n';

/** Splits the text into rows of cells. Quoted cells may hold the separator or a new line. */
function cells(text) {
  const firstLine = text.split('\n', 1)[0];
  const separator = ['\t', ';', ','].find((s) => firstLine.includes(s)) ?? ',';
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === separator || c === '\n') {
      rows.at(-1).push(cell);
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map((r) => r.map((v) => v.replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
}

const heading = (cell) => {
  const plain = cell.normalize('NFC').toLowerCase().replace(/[\s.'’_-]/g, '');
  return Object.keys(COLUMNS).find((k) => COLUMNS[k].includes(plain));
};

/** Returns { students: [{ rollNo, name, parents }], problems: [text] }. */
export function readClassList(text) {
  const rows = cells(text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'));
  const problems = [];
  if (!rows.length) return { students: [], problems };
  if (text.includes('\ufffd')) problems.push('Some letters could not be read. In Excel save the file as "CSV UTF-8", or copy and paste the cells here.');

  let columns = Object.keys(COLUMNS);
  let first = 1;
  const headings = rows[0].map(heading);
  if (headings.includes('name') && headings.includes('rollNo')) {
    columns = headings;
    rows.shift();
    first = 2;
  }
  const seen = new Map();
  const students = [];
  rows.forEach((row, i) => {
    const value = (key) => row[columns.indexOf(key)] ?? '';
    const where = `Row ${i + first}`;
    const digits = value('rollNo').replace(/[०-९૦-૯]/g, (d) => (d.codePointAt(0) & 0xf) - 6);
    const rollNo = /^\d{1,3}$/.test(digits) ? Number(digits) : 0;
    const name = value('name');
    if (!rollNo) problems.push(`${where}: the roll number must be from 1 to 999`);
    else if (seen.has(rollNo)) problems.push(`${where}: roll number ${rollNo} is already in row ${seen.get(rollNo)}`);
    else seen.set(rollNo, i + first);
    if (!name) problems.push(`${where}: the student’s name is missing`);
    if ([name, ...RELATIONS.map(value)].some((v) => v.length > 80)) problems.push(`${where}: a name is longer than 80 letters`);
    students.push({ rollNo, name, parents: RELATIONS.filter(value).map((relation) => ({ relation, name: value(relation) })) });
  });
  return { students, problems };
}

/** One name per line, with an email after it for those who have one. */
export const readTeachers = (text) => text.split('\n').map((line) => {
  const email = line.match(/[^\s,;<>]+@[^\s,;<>]+/)?.[0] ?? '';
  return { name: line.replace(email, '').replace(/[\t,;<>]+/g, ' ').replace(/\s+/g, ' ').trim(), email };
}).filter((t) => t.name);
