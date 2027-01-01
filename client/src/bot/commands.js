// Turns what the teacher types or says into something the panel can do.
// Anything not recognised here goes to the chat.
import { sound, wordsOf } from './words.js';

const group = (text) => new Set(wordsOf(text).map(sound));

const W = {
  who: group('kisne kisney kis kiska kiski kiske kinka kinki kinhone kaun kon kiska jisne jinhone jinka jinki kisko kise kisi who whose किसने किन्होंने जिन्होंने'),
  not: group('nahi nahin nhi nai nahee not didnt hasnt havent dont isnt'),
  left: group('baki baqi adhura adhuri adhure left remaining pending incomplete unfinished reh rah रह'),
  did: group('kiya kiye kia karke kar karkar pura puri pure poora complete completed done did finish finished hua hue ho banaya likha'),
  homework: group('homework homeworks hw grihkarya होमवर्क गृहकार्य'),
  work: group('kaam kam work'),
  list: group('list suchi naam nam names name लिस्ट सूची'),
  read: group('padho padh padhna padhkar sunao suna sunana sunaiye batao bata batana bataiye bolo bol bolna boliye dikhao dikha dikhana read tell show say give'),
  children: group('bacha bache bacho bachon bachcha bachche bachcho bachchon student students child children kids बच्चा बच्चे बच्चों'),
  many: group('kitne kitna kitni kitno kitnon many total kul टोटल'),
  what: group('kya what konsa kaunsa kaunse'),
  got: group('mila mili diya di tha thi was given milega milegi'),
  you: group('tum tu tumhara tumhari tumhe tumhein tumko aap aapka aapki aapko apka apko tumne aapne tera teri apna apni you your'),
  again: group('phir fir phirse firse dobara dubara repeat again wapas'),
  more: group('aur more another dusra dusri doosra doosri दूसरा दूसरी'),
  said: group('bola boli kaha said'),
  once: group('baar bar'),
  speak: group('bolo bol bolna boliye batao speak talk baat voice awaaz aawaz बात आवाज़'),
  hindi: group('hindi हिंदी हिन्दी'),
  english: group('english angrezi angreji inglish इंग्लिश इंगलिश अंग्रेज़ी अंग्रेजी'),
  hide: group('hide chupa chupao chhupao chipa chipao chhipao छुपाओ छिपाओ छुपा छिपा'),
  away: group('hatao hata remove'),
  lucky: group('lucky laki लकी'),
  notebook: group('copy copies kopi notebook कॉपी कॉपियाँ'),
  check: group('check chek dekhe dekhu dekhen dekhni चेक देखें'),
  activity: group('activity activities ektiviti punishment punish panishment saja sazaa एक्टिविटी गतिविधि पनिशमेंट सज़ा'),
  mission: group('mission missions मिशन'),
  fun: group('mazedar mazedaar majedar maje maza masti fun funny मज़ेदार'),
  make: group('karvao karwao karao karo do dedo kuch kaam kam करवाओ'),
  change: group('badlo badal badaldo change'),
  praise: group('tarif tareef taarif shabash shabas shabaash shabashi shabaashi praise clap taali tali taaliyan taliyan तारीफ़ शाबाश शाबाशी ताली तालियाँ'),
  all: group('sab sabhi sabki sabka sabko sabke puri poori class klas everyone all क्लास पूरी'),
  goal: group('lakshya goal inaam inam reward target prize लक्ष्य इनाम गोल'),
  joke: group('chutkula chutkule joke jokes jok hasao hansao hasa hansa mazak majak laugh चुटकुला जोक हँसाओ हंसाओ'),
  back: group('pichla pichle pichhla pichhle piche peeche previous पिछला पिछले पीछे'),
  on: group('agla agle aage next अगला अगले आगे'),
  stop: group('chup ruko ruk stop quiet khamosh shant चुप रुको'),
  enough: group('bas बस'),
  close: group('band बंद'),
  hello: group('namaste namaskar hello helo hi hey salam pranam नमस्ते हेलो हैलो हाय'),
  good: group('good gud shubh suprabhat गुड शुभ'),
  daytime: group('morning afternoon evening day prabhat मॉर्निंग आफ्टरनून'),
  night: group('night ratri raatri नाइट'),
  bye: group('bye goodbye alvida milenge milte बाय अलविदा मिलेंगे'),
  thanks: group('dhanyavad dhanyawad dhanyavaad shukriya thanks thank thankyou थैंक थैंक्स धन्यवाद शुक्रिया'),
  how: group('kaise kaisa kaisi haal how'),
  help: group('help madad sahayata मदद हेल्प'),
  can: group('sakte sakta sakti aata ata aati can karte'),
  understand: group('samajh samaj samjh samjha understand understood समझ'),
  stuck: group('atka atke atki atak stuck doubt doubts problem अटके अटका डाउट'),
  hard: group('mushkil muskil kathin hard difficult मुश्किल कठिन'),
  asked: group('sawal savaal question questions prashn सवाल प्रश्न'),
  kites: group('patang patange patangen kite kites aasman asman sky पतंग पतंगें आसमान'),
  voice: group('voice awaaz aawaz awaz volume sound आवाज़ आवाज'),
  slow: group('dhire dheere dhime dheeme aahista ahista aaram slow slower slowly धीरे धीमे आहिस्ता'),
  fast: group('tez tej tezi fast faster quickly jaldi तेज़ तेज जल्दी'),
  loud: group('zor jor zorse loud louder loudly ooncha uncha oonchi unchi badhao ज़ोर जोर ऊँचा ऊँची बढ़ाओ'),
  dont: group('mat itna itne itni not dont too मत'),
  play: group('game games khel khelo khelte khelenge khelna play quiz khelein गेम खेल खेलो'),
  riddle: group('paheli paheliyan pahelian riddle riddles bujho पहेली पहेलियाँ बूझो'),
  tables: group('pahada pahade table tables maths math ganit पहाड़ा पहाड़े टेबल गणित'),
  letters: group('antakshari antakshri antaksari akshar letter letters अंताक्षरी अंत्याक्षरी अक्षर'),
  answer: group('jawab javab uttar answer जवाब उत्तर'),
  hint: group('hint ishara sanket clue हिंट इशारा'),
  right: group('sahi right correct सही'),
  wrong: group('galat wrong incorrect गलत ग़लत'),
  moves: group('jao ja jana go chalo din day dino days'),
};

/** Small words that say nothing about the topic. */
const SMALL = group(`bilkul ekdam pucho puchho poocho puch ask lagao chalo chalao lets पूछो thoda thodi thode little bit more normal speed so ne ka ki ke ko se hai hain he ho hoo hu hun hi bhi to tha the thi aaj ab abhi kal please plz zara jara na bhai yaar ji sir madam
  unka unke unki unko inka inke mujhe mujhko hume humein hamein hamare me mein mai main par pe wale walon walo wala the has have is are was were it to of in on by for today a an i my out all their them they do that this and
  aaya aaye aayi gaya gaye gayi kar karo karna karne lo le liya de do dena kare karen kab sa dijiye kijiye raho hona koi kuch ek one baar bar kaha kahan bola boli laye raha rahe
  kaam roll number numbers no nambar name draw time hafte week udi udti ud जाओ कहाँ हूँ यू नंबर रोल`);
const KNOWN = new Set([...SMALL, ...Object.values(W).flatMap((g) => [...g])]);

/** What was said, as questions the rules can ask. */
function hear(text) {
  // "tata" sounds like "tha" once it is shortened, so it is swapped before.
  const words = wordsOf(text.replace(/home\s+work/gi, 'homework').replace(/होम\s+वर्क/g, 'होमवर्क')).map((w) => (/^(tata|टाटा)$/i.test(w) ? 'bye' : w));
  const sounds = words.map((w) => (/^\p{Nd}+$/u.test(w) ? '#' : sound(w)));
  const known = (s) => s === '#' || KNOWN.has(s);
  return {
    has: (...names) => names.every((name) => sounds.some((s) => W[name].has(s))),
    any: (...names) => names.some((name) => sounds.some((s) => W[name].has(s))),
    first: (name) => W[name].has(sounds[0]),
    length: words.length,
    // Every word is one of ours. "Who did it" is about the homework, "who made the Taj Mahal" is not.
    ours: sounds.every(known),
    words,
  };
}

const TOPICS = ['list', 'homework', 'work', 'joke', 'activity', 'mission', 'lucky', 'praise', 'kites', 'goal', 'children', 'who', 'many', 'back', 'on'];
const about = (h) => h.ours || h.any('homework');
const notDone = (h) => h.has('left') || (h.has('not') && h.any('did', 'homework', 'work'));

// The first match wins, so the more exact commands come first.
const COMMANDS = [
  ['stop', (h) => (h.has('stop') && (h.ours || h.length <= 3) && !h.any('asked')) || (h.ours && h.length <= 3 && (h.has('enough') || h.has('close')))],
  ['lucky', (h) => h.has('lucky') || (h.ours && h.has('who', 'notebook', 'check'))],
  ['hideRest', (h) => (h.has('hide') && (h.ours || h.any('list'))) || (h.has('away') && h.any('list', 'children'))],
  ['activity', (h) => h.has('activity') || (h.ours && (h.has('mission') || h.has('change') || (h.has('fun') && h.any('make') && !h.any('read')) || (h.has('more', 'work') && !h.any('left', 'who'))))],
  ['praise', (h) => h.has('praise')],
  ['hindi', (h) => h.ours && h.length <= 5 && h.has('hindi', 'speak') && !h.any('homework')],
  ['english', (h) => h.ours && h.length <= 5 && h.has('english', 'speak') && !h.any('homework')],
  ['louder', (h) => h.ours && h.length <= 6 && !h.any(...TOPICS) && ((h.has('loud') && h.any('speak', 'voice')) || (h.has('voice', 'fast') && !h.any('dont')))],
  ['slower', (h) => h.ours && h.length <= 6 && !h.any(...TOPICS) && ((h.has('slow') && !h.any('dont')) || h.has('fast', 'dont'))],
  ['faster', (h) => h.ours && h.length <= 6 && !h.any(...TOPICS) && ((h.has('fast') && !h.any('dont')) || h.has('slow', 'dont'))],
  ['riddle', (h) => h.ours && h.has('riddle')],
  ['letters', (h) => h.ours && h.has('letters') && (h.any('play', 'read', 'make') || h.length <= 2)],
  ['tables', (h) => h.ours && !h.any('homework') && h.has('tables') && (h.any('play', 'asked') || h.length <= 2)],
  ['games', (h) => h.ours && h.has('play') && !h.any('homework')],
  ['hint', (h) => h.ours && h.has('hint')],
  // The panel uses these three only while a game is on.
  ['answer', (h) => h.ours && h.has('answer') && !h.any('right', 'wrong', 'homework')],
  ['wrong', (h) => h.ours && !h.any('homework') && h.length <= 4 && (h.has('wrong') || h.has('right', 'not'))],
  ['right', (h) => h.ours && !h.any('homework') && h.length <= 4 && h.has('right')],
  ['thanks', (h) => h.has('thanks') && h.length <= 5],
  ['bye', (h) => h.ours && (h.has('bye') || h.has('good', 'night'))],
  ['who', (h) => h.ours && h.has('you') && h.any('who', 'list') && !h.any('homework', 'work', 'read')],
  ['how', (h) => h.ours && h.has('how') && !h.any('many', 'homework') && h.length <= 6],
  ['help', (h) => h.ours && !h.any('homework', 'who') && (h.has('help') || h.has('you', 'can') || h.has('what', 'can'))],
  ['repeat', (h) => h.ours && !h.any(...TOPICS) && (h.has('again') || (h.has('what', 'said') && h.length <= 4) || h.has('more', 'once'))],
  ['question', (h) => h.ours && ((h.has('understand') && h.has('not')) || h.has('stuck') || h.has('hard', 'asked')) || (h.has('stuck') && h.any('asked'))],
  ['kites', (h) => h.has('kites') && about(h)],
  ['joke', (h) => h.has('joke') || (h.ours && h.has('fun', 'read'))],
  ['goal', (h) => h.has('goal') && h.ours],
  ['previous', (h) => h.ours && h.has('back', 'moves')],
  ['next', (h) => h.ours && h.has('on', 'moves')],
  ['count', (h) => about(h) && h.has('many') && (h.any('children') || h.any('left') || h.has('did')) && !h.has('what')],
  ['rest', (h) => about(h) && notDone(h) && (h.any('who', 'homework', 'work', 'list', 'read', 'children', 'more') || h.length <= 2)],
  ['homework', (h) => about(h) && !h.any('who') && h.any('homework', 'work') && !h.any('not') && (h.any('what', 'read', 'many') || h.has('got'))],
  ['done', (h) => about(h) && !h.any('you') && ((h.has('who') && h.any('did')) || (h.has('list') && (h.any('read', 'homework', 'did') || h.length === 1)))],
  ['hello', (h) => h.length <= 6 && h.ours && (h.first('hello') || h.has('good', 'daytime'))],
  ['more', (h) => h.ours && h.any('more', 'on') && h.length <= 4 && !h.any('not', ...TOPICS.filter((t) => t !== 'on'))],
];

/**
 * Returns { type }. Praise and activities also have `words` to look for a child in (see findChild), `rollNo`, `all` when the
 * whole class is meant, and `someone` when there is a word that must be a name, because it is none of ours.
 */
export function understand(text) {
  const h = hear(text);
  const type = (h.length && COMMANDS.find(([, matches]) => matches(h))?.[0]) || 'chat';
  if (!['activity', 'praise'].includes(type)) return { type };
  const roll = text.match(/\p{Nd}+/u)?.[0].replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966);
  return {
    type, words: h.words, ...(roll && { rollNo: Number(roll) }), ...(!roll && !h.ours && { someone: true }), ...(!roll && h.ours && h.any('all') && { all: true }),
  };
}

/** The child of this list who was named, whatever the spelling. Nobody when two children share the name. */
export function findChild(students, words = []) {
  const said = new Set(words.map(sound));
  const parts = (s) => wordsOf(s.name).map(sound);
  const hits = students.filter((s) => said.has(parts(s)[0]));
  if (hits.length < 2) return hits[0] ?? null;
  const full = hits.filter((s) => parts(s).slice(1).some((p) => said.has(p)));
  return full.length === 1 ? full[0] : null;
}
