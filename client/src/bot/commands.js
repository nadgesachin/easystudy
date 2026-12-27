// Turns what the teacher types or says into something the panel can do.
// Anything not recognised here goes to the chat.

const tidy = (text) => text.normalize('NFD').replace(/\u093c/g, '').toLowerCase();
const any = (...words) => { const list = words.map(tidy); return (text) => list.some((w) => text.includes(w)); };
/** Whole words, for short ones that also hide inside others ("hi" in "nahi"). */
const whole = (...words) => (text) => text.split(/[^\p{L}\p{M}\p{N}]+/u).some((w) => words.includes(w));

const homework = any('होमवर्क', 'homework', 'home work', 'गृहकार्य');
const notDone = any('नहीं किया', 'नही किया', 'nahi kiya', 'nahin kiya', 'nahi kia', 'बाकी', 'baaki', 'baki', 'not done', 'not finished', "didn't", 'didn’t', 'did not', 'who is left');
const who = any('किसने', 'किस ने', 'किन', 'कौन', 'लिस्ट', 'नाम', 'kisne', 'kis ne', 'kinhone', 'kaun', 'who', 'list', 'naam', 'names');
const finished = any('किया', 'कर लिया', 'पूरा', 'kiya', 'kia', 'pura', 'poora', 'done', 'did', 'finish', 'complete');

// The first match wins, so the more exact commands come first.
const COMMANDS = [
  ['stop', (t) => any('चुप', 'रुको', 'बंद करो', 'chup', 'ruko', 'band karo')(t) || whole('stop', 'quiet')(t)],
  ['lucky', any('लकी', 'lucky')],
  ['hideRest', any('छुपा', 'छिपा', 'chhupa', 'chupa', 'hide')],
  ['activity', any('एक्टिविटी', 'गतिविधि', 'activity', 'पनिशमेंट', 'punish', 'सजा दो', 'सजा क्या', 'saza', 'दूसरा काम दो', 'बदलो', 'badlo')],
  ['praise', any('तारीफ', 'शाबाश', 'tareef', 'tarif', 'shabash', 'shabaash', 'praise', 'well done')],
  ['rest', (t) => notDone(t) && (who(t) || homework(t) || any('दिखा', 'dikha', 'show', 'बता', 'bata')(t))],
  ['done', (t) => who(t) && finished(t)],
  ['question', (t) => any('समझ नहीं', 'समझ नही', 'samajh nahi', 'samajh nahin', 'अटक', 'atak', 'stuck', 'did not understand', 'doubt', 'डाउट', 'मुश्किल सवाल', 'mushkil sawal', 'hard question')(t)],
  ['tree', (t) => any('पेड़', 'the tree', 'class tree', 'पत्ती', 'patti')(t) || whole('ped', 'tree')(t)],
  ['joke', any('चुटकुला', 'जोक', 'chutkula', 'joke')],
  ['goal', any('लक्ष्य', 'इनाम', 'lakshya', 'inaam', 'goal', 'reward')],
  ['previous', any('पिछला दिन', 'पिछले दिन', 'pichhla din', 'pichla din', 'previous day')],
  ['next', any('अगला दिन', 'अगले दिन', 'agla din', 'next day')],
  ['homework', (t) => homework(t) && any('क्या', 'पढ', 'बता', 'सुना', 'kya', 'padh', 'bata', 'suna', 'what', 'read', 'tell')(t)],
  ['hello', (t) => t.length < 25 && (any('नमस्ते', 'namaste')(t) || whole('hello', 'hi', 'हेलो', 'हैलो')(t))],
];

/** Returns { type, rollNo? }. */
export function understand(text) {
  const t = tidy(text).trim();
  const type = COMMANDS.find(([, matches]) => matches(t))?.[0] ?? 'chat';
  const roll = ['activity', 'praise'].includes(type) && t.match(/\p{Nd}+/u)?.[0].replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966);
  return roll ? { type, rollNo: Number(roll) } : { type };
}
