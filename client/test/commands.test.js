import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChild, understand } from '../src/bot/commands.js';
import { line } from '../src/bot/lines.js';
import { sound } from '../src/bot/words.js';

// Said the way teachers say it, in both scripts. "chat" must stay chat: these are not about the panel.
const cases = {
  done: ['किसने होमवर्क किया', 'kisne homework kiya', 'kis kis ne kiya', 'kis-kis ne homework kar liya', 'किस किसने होमवर्क कर लिया है', 'kaun kaun homework karke aaya hai', 'कौन कौन काम करके आया', 'homework kisne kisne kiya hai batao', 'jinhone kiya unka naam bolo', 'jinka ho gaya unke naam batao', 'kiska kiska homework complete hai', 'किसका होमवर्क पूरा है', 'list padho', 'लिस्ट पढ़ो', 'list sunao', 'read the list', 'read out the names', 'who did homework?', 'Who finished the homework', 'who has done it', 'naam padh ke sunao', 'होमवर्क करने वालों की लिस्ट, जिन्होंने पूरा किया', 'aaj kis kis ne kaam pura kiya', 'copy bhai kisne kisne homework kiya hai aaj', 'kon kon homework kiya', 'बताओ किसने होमवर्क पूरा किया', 'homework kiska kiska ho gaya', 'kis bachche ne homework kiya', 'sabka naam bolo jisne homework kiya', 'कॉपी भाई लिस्ट सुनाओ'],
  rest: ['किसने होमवर्क नहीं किया?', 'kisne nhi kiya', 'kis kis ne nahi kiya', 'kis kis ne nhi kia homework', 'kaun nahi karke aaya', 'कौन कौन नहीं करके आया', 'kiska homework baki hai', 'किसका काम बाकी है', 'kiska baaki hai', 'baki naam batao', 'बाकी नाम दिखाओ', 'aur baki?', 'और बाकी बच्चे?', 'kiska adhura hai', 'किसका अधूरा है', 'jinhone nahi kiya unke naam batao', 'who is left', 'who did not do the homework', "who didn't do homework", "who hasn't finished", 'kisne homework nahin kiya hai', 'homework kisne nai kiya', 'kaun reh gaya', 'किस किस ने होमवर्क नहीं किया है', 'kon kon homework nahi kiya', 'jisne homework nahi kiya uska naam batao', 'kaun homework nahi laya', 'kisne kaam nahi kiya', 'किनका होमवर्क अधूरा है', 'homework kiska nahi hua'],
  count: ['kitne bachcho ne homework kiya', 'कितने बच्चों ने किया', 'kitno ne kiya', 'kitne baki hai', 'कितने बच्चे बाकी हैं', 'how many finished', 'how many are left', 'total kitne hue', 'kitne bache homework karke aaye', 'aaj kitne bachchon ka homework pura hua', 'कितने लोगों ने होमवर्क किया', 'kitne bachche reh gaye', 'homework kitno ka baki hai'],
  hideRest: ['बाकी नाम छुपाओ', 'naam hatao', 'नाम हटाओ', 'hide the names', 'naam chupa do'],
  lucky: ['लकी चेक करो', 'lucky check', 'लकी नाम बताओ', 'lucky draw karo', 'kiski copy check kare', 'किसकी कॉपी चेक करें'],
  activity: ['एक्टिविटी दो', 'give an activity', 'ek activity do', 'सज़ा क्या मिलेगी', 'saja do', 'punishment do', 'एक्टिविटी बदलो', 'kuch mazedaar kaam do', 'mission do', 'कोई मिशन दो', 'कुछ मज़ेदार करवाओ', 'kuch masti karwao', 'ek mazedar activity batao', 'dusri activity do', 'unko saza do', 'सज़ा दो', 'aur ek kaam do'],
  praise: ['आरव की तारीफ़ करो', 'aarav ki tarif karo', 'roll number 3 ki tareef karo', 'शाबाशी दो', 'shabashi do', 'praise roll 4', 'aarav ko shabash bolo', 'taali bajao', 'तालियाँ बजाओ', 'sabki tareef karo', 'पूरी क्लास को शाबाशी दो', 'rohan ko shabashi do', 'रोहन के लिए ताली बजाओ'],
  homework: ['आज होमवर्क क्या है', 'homework kya tha', 'homework kya mila tha', 'kya homework tha', 'aaj ka homework batao', 'आज का होमवर्क सुनाओ', 'read the homework', 'what was the homework', 'kya kaam mila tha', 'homework padh kar sunao', 'aaj kya homework diya hai', 'कल का होमवर्क क्या है', 'maths ka homework kya hai', 'homework kitna hai'],
  goal: ['लक्ष्य कितना हुआ', 'goal kitna hua', 'what is the reward', 'inaam kya hai', 'इनाम कब मिलेगा', 'hafte ka goal batao'],
  joke: ['एक चुटकुला सुनाओ', 'ek joke sunao', 'tell me a joke', 'koi joke maro', 'hasao', 'हमें हँसाओ', 'kuch funny bolo', 'chutkula suna do yaar', 'mazedar chutkula', 'ek aur joke', 'phir se joke sunao', 'koi mazak karo'],
  previous: ['पिछला दिन दिखाओ', 'pichle din ki list', 'previous day', 'ek din piche jao'],
  next: ['अगला दिन', 'agle din par jao', 'next day'],
  stop: ['चुप हो जाओ', 'chup', 'chup raho', 'stop', 'बंद करो', 'bas karo', 'बस', 'ruk jao', 'रुक जाओ', 'khamosh', 'quiet please', 'chup ho ja', 'bas ab chup', 'रुको ज़रा', 'stop it', 'band ho jao'],
  hello: ['नमस्ते', 'namaskar', 'Hi!', 'hello', 'hello copy bhai', 'good morning', 'गुड मॉर्निंग'],
  question: ['Which question was hard? stuck questions', 'किस सवाल में अटके?', 'kisko samajh nahi aaya', 'konsa sawal mushkil tha', 'कौन सा सवाल मुश्किल था', 'kisi ko doubt hai', 'kya samajh me nahi aaya', 'kaha atke', 'kis question me problem hai', 'कौन सा सवाल समझ नहीं आया', 'bachche kahan atke hain'],
  kites: ['show the kites', 'पतंग दिखाओ', 'patang dikhao', 'kitni patang udi'],
  repeat: ['फिर से बोलो', 'phir se bolo', 'fir se bolna', 'dobara bolo', 'दोबारा बताओ', 'repeat', 'say that again', 'kya bola', 'क्या कहा', 'ek baar aur bolo', 'samajh nahi aaya phir se bolo', 'ek baar phir batao', 'kya bola tumne', 'phir se', 'दोबारा'],
  more: ['next', 'next question', 'agla sawal', 'अगला सवाल', 'ek aur', 'एक और', 'ek aur sunao', 'और सुनाओ', 'another one', 'one more', 'aur ek', 'dusra sunao', 'दूसरा सुनाओ', 'aur', 'ek aur batao'],
  thanks: ['धन्यवाद', 'dhanyawad copy bhai', 'shukriya', 'thank you', 'थैंक यू', 'thanks bhai'],
  who: ['tum kaun ho', 'तुम कौन हो', 'tumhara naam kya hai', 'आपका नाम क्या है', 'who are you', 'what is your name', 'aap kon ho', 'kaun ho tum', 'tera naam kya hai'],
  how: ['tum kaise ho', 'कैसे हो', 'aap kaise hain', 'how are you', 'kaise ho bhai', 'kya haal hai copy bhai'],
  help: ['tum kya kar sakte ho', 'तुम क्या क्या कर सकते हो', 'kya kya aata hai tumhe', 'help', 'madad karo', 'मदद', 'what can you do', 'tumhe kya aata hai', 'kya kya kar sakte ho'],
  bye: ['bye', 'bye bye copy bhai', 'alvida', 'अलविदा', 'kal milenge', 'goodbye', 'टाटा'],
  hindi: ['hindi mein bolo', 'हिंदी में बोलो', 'speak in hindi'],
  english: ['english mein bolo', 'अंग्रेज़ी में बोलो', 'speak english', 'इंग्लिश में बोलो'],
  slower: ['dheere bolo', 'धीरे बोलो', 'thoda dheere bolo', 'aaram se bolo', 'itna tez mat bolo', 'speak slowly', 'speak slower please', 'थोड़ा धीरे बोलो भाई', 'don’t speak so fast', 'aahista bolo'],
  faster: ['tez bolo', 'तेज़ बोलो', 'thoda jaldi bolo', 'speak faster', 'itna dheere mat bolo', 'thoda tez bolo'],
  louder: ['zor se bolo', 'ज़ोर से बोलो', 'awaaz badhao', 'आवाज़ बढ़ाओ', 'speak louder', 'thoda zor se bolo', 'awaaz tez karo', 'volume badhao'],
  games: ['game khelo', 'गेम खेलो', 'koi game khelte hain', 'चलो खेलते हैं', 'lets play a game', 'ek khel khelo'],
  riddle: ['ek paheli pucho', 'पहेली पूछो', 'ask a riddle', 'paheli sunao', 'ek aur paheli'],
  tables: ['pahade ka game khelo', 'table quiz', 'maths quiz karo', 'पहाड़े पूछो', 'maths ke sawal pucho'],
  letters: ['antakshari khelo', 'अंताक्षरी खेलो', 'antakshari'],
  answer: ['jawab batao', 'जवाब बताओ', 'show the answer', 'uttar kya hai'],
  hint: ['hint do', 'ek hint do', 'give a hint', 'इशारा दो'],
  right: ['sahi hai', 'सही जवाब', 'correct', 'bilkul sahi'],
  wrong: ['galat hai', 'गलत', 'wrong answer', 'sahi nahi hai'],
  chat: ['pahad kaise bante hain', 'cricket kaise khelte hain', 'letter kaise likhte hain', 'maths kyu padhte hain', 'mera jawab sahi hai kya ganga sabse lambi nadi hai', 'kachhua dheere kyun chalta hai', 'cheetah kitna tez daudta hai', 'इंद्रधनुष में कितने रंग होते हैं', 'why is the sky blue', 'barish kaise hoti hai', 'नहीं, कुछ और बताओ', 'बारिश क्यों होती है', 'ek kahani sunao', 'एक कहानी सुनाओ', 'bharat ki rajdhani kya hai', 'who is the prime minister of india', 'what is 7 times 8', 'suraj kitna bada hai', 'mujhe hindi sikhao', 'what is the hindi word for sun', 'sabse bada janwar kaun sa hai', 'kaun jeeta match', 'hindi ki kavita sunao', 'chand par kaun gaya tha', 'मछली कैसे साँस लेती है', 'gandhi ji ne kya kiya tha', 'taj mahal kisne banaya', 'ताजमहल किसने बनवाया', 'bulb ka avishkar kisne kiya', 'who invented the telephone', 'how many planets are there', 'ek saal me kitne din hote hai', 'english me sun ko kya kehte hai', 'chidiya kaise udti hai', 'next prime number batao', 'what does help mean', 'bus kaise chalti hai', 'phool ke naam batao', 'पाँच फलों के नाम बताओ', 'list of planets', 'kitne grah hai', 'do you like cricket', 'duniya me kitne desh hai', 'what did gandhi do', 'kabir kaun the', 'शेर का घर कहाँ है', 'tell me about stars', 'how do birds fly', 'kya tum school jate ho', '2 plus 2 kitna hota hai', 'mera naam kya hai', 'kal chhutti hai kya', 'delhi kahan hai', 'pani kaise banta hai', 'kitne baje hain', 'aaj kaun sa din hai', 'what day is it today', 'kaunsa planet sabse bada hai', 'who made this app', 'copy kaise banti hai', 'kya tumhe khana pasand hai', 'good boy', 'सूरज कब निकलता है', 'ek kavita sunao', 'hello ka matlab kya hai', 'help the farmer lesson samjhao', 'goal ka spelling batao', 'kabaddi me kitne khiladi hote hain', 'stop ka opposite kya hai', 'homework kyu dete hain', 'thank you ko hindi me kya kehte hain', 'pichle saal kaun jeeta'],
};

for (const [type, texts] of Object.entries(cases)) {
  test(`understands: ${type}`, () => { for (const t of texts) assert.equal(understand(t).type, type, t); });
}

test('an activity can name a roll number', () => {
  assert.partialDeepStrictEqual(understand('रोल नंबर 5 को एक्टिविटी दो'), { type: 'activity', rollNo: 5 });
  assert.partialDeepStrictEqual(understand('रोल नंबर १२ को एक्टिविटी दो'), { type: 'activity', rollNo: 12 });
});

test('praise can name a roll number', () => assert.partialDeepStrictEqual(understand('roll number 3 ki tareef karo'), { type: 'praise', rollNo: 3 }));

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

test('spellings of one word sound the same', () => {
  for (const same of [['nahi', 'nhi', 'नहीं', 'नही'], ['kiya', 'kia', 'किया'], ['baki', 'baaki', 'बाकी'], ['Aarav', 'Arav', 'आरव'], ['tareef', 'tarif', 'तारीफ़']]) assert.equal(new Set(same.map(sound)).size, 1, same.join());
  assert.notEqual(sound('chup'), sound('chupa'));
});

test('praise can name a child in any spelling, or the whole class', () => {
  const kids = ['Aarav Patel', 'Diya Varli', 'Diya Shah', 'Rohan Kamli'].map((name) => ({ name }));
  const named = (text) => findChild(kids, understand(text).words)?.name;
  assert.equal(named('आरव की तारीफ़ करो'), 'Aarav Patel');
  assert.equal(named('arav ko shabashi do'), 'Aarav Patel');
  assert.equal(named('रोहन के लिए ताली बजाओ'), 'Rohan Kamli');
  assert.equal(named('diya shah ki tarif karo'), 'Diya Shah');
  assert.equal(named('diya ki tarif karo'), undefined, 'two children have this name');
  assert.equal(named('shabashi do'), undefined);
  assert.partialDeepStrictEqual(understand('sabki tareef karo'), { type: 'praise', all: true });
  assert.partialDeepStrictEqual(understand('पूरी क्लास को शाबाशी दो'), { type: 'praise', all: true });
});

test('nothing at all is no command', () => { for (const t of ['', '   ', '???', '😀']) assert.equal(understand(t).type, 'chat'); });
