// What the bot says by itself. Each entry has a few versions, so it does not sound the same every day.
const LINES = {
  hello: [
    ['नमस्ते! मैं हूँ कॉपी भाई। मेरे पन्नों में सबका हिसाब है!', 'Hello! I am Copy Bhai. My pages know everything!'],
    ['नमस्ते क्लास! कॉपी भाई हाज़िर है। चलो, होमवर्क देखते हैं!', 'Hello class! Copy Bhai is here. Let’s look at the homework!'],
  ],
  open: [['अभी साइन-ऑफ चालू है। पक्की लिस्ट सुबह बताऊँगा।', 'Sign-off is still open. I will read the final list in the morning.']],
  allDone: [
    ['कमाल कर दिया! सबका होमवर्क पूरा। आज तो मैं नाचूँगा!', 'Amazing! Everyone finished. Today I will dance!'],
    ['पूरी क्लास ने होमवर्क किया! मेरे पन्ने खुशी से फड़फड़ा रहे हैं।', 'The whole class did it! My pages are flapping with joy.'],
  ],
  done: [
    ['शाबाश! {n} बच्चों ने होमवर्क पूरा किया। {names}। तालियाँ!', 'Well done! {n} children finished their homework. {names}. A big clap!'],
    ['आज के सितारे हैं {n}। {names}। वाह, मेरी तो जिल्द चमक गई!', 'Today we have {n} stars. {names}. Wow, my cover is shining!'],
  ],
  praise: [
    ['वाह {name}! तुम्हारी मेहनत देखकर मेरे पन्ने ताली बजा रहे हैं!', 'Wow {name}! My pages are clapping for your hard work!'],
    ['शाबाश {name}! आज तो एक सुनहरा सितारा तुम्हारे नाम!', 'Well done {name}! A golden star for you today!'],
    ['{name}, कमाल! ऐसे ही चमकते रहो!', '{name}, brilliant! Keep shining!'],
  ],
  none: [['अभी इस लिस्ट में कोई नाम नहीं है। चलो, कल इसे भर देंगे!', 'No names on this list yet. Let’s fill it tomorrow!']],
  rest: [
    ['इनका काम अभी बाकी है। {names}। कोई बात नहीं, आज पूरा कर लेंगे!', 'These children still have work to finish. {names}. No problem, we will finish it today!'],
    ['इनकी कॉपी मुझे ढूँढ रही है। {names}। मिलकर पूरा करते हैं!', 'These notebooks are still waiting. {names}. Let’s finish together!'],
  ],
  // For classes where the names of these children stay on the teacher's phone.
  restCount: [
    ['अभी ज़मीन पर बची पतंगें: {n}। कोई बात नहीं, आज पूरा करके टीचर को दिखाओ, फिर उड़ेगी!', 'Kites still on the ground: {n}. Finish today, and up they go!'],
    ['इतनी पतंगें हवा का इंतज़ार कर रही हैं: {n}। मिलकर उड़ाते हैं!', 'Kites waiting for the wind: {n}. Let’s get them up together!'],
  ],
  unsignedCount: [
    ['जिनके घर से साइन नहीं आया: {n}। काम किया हो तो अपनी कॉपी टीचर को दिखाओ!', 'No sign from home yet: {n}. Show your teacher your notebook!'],
  ],
  notHere: [['रोल नंबर से मैं कुछ नहीं बताता। शाबाशी देनी हो तो आसमान में किसी पतंग को छुओ!', 'I do not answer to roll numbers. To praise someone, tap a kite in the sky!']],
  mission: [
    ['ढम ढम ढम! पूरी क्लास का मिशन: {activity}! कौन करेगा?', 'Drum roll! A mission for the class: {activity}! Who wants to try?'],
  ],
  activity: [
    ['{name}, तुम्हारे लिए एक मज़ेदार काम। {activity}!', '{name}, here is something fun for you. {activity}!'],
    ['ढम ढम ढम! {name}, आज का मिशन है: {activity}!', 'Drum roll! {name}, your mission today: {activity}!'],
  ],
  unsigned: [
    ['इनकी डायरी पर साइन नहीं है। {names}। काम किया हो तो अपनी कॉपी टीचर को दिखाओ!', 'No sign from home for {names}. If you did the work, show your teacher your notebook!'],
  ],
  notebook: [
    ['{name}, घर से साइन नहीं आया। अपनी कॉपी टीचर को दिखाओ, फिर तुम्हारा नाम भी चमकेगा!', '{name}, there is no sign from home. Show your teacher your notebook, then your name will shine too!'],
  ],
  kites: [
    ['देखो आसमान! आज {n} पतंगें उड़ रही हैं!', 'Look at the sky! {n} kites are flying today!'],
    ['हर पूरे होमवर्क की एक पतंग। आज {n} पतंगें ऊपर हैं!', 'One kite for each child who finished. {n} kites are up today!'],
  ],
  question: [
    ['चलो साथ में सोचते हैं। {work}। किसे तरीका पता है?', 'Let’s think together. {work}. Who knows a way to do it?'],
    ['ये सवाल थोड़ा मुश्किल था। {work}। अटकना गलत नहीं, पूछना बहादुरी है!', 'This one was hard. {work}. Being stuck is fine, and asking is brave!'],
  ],
  noQuestion: [['आज कोई अटका हुआ सवाल नहीं है। वाह!', 'No stuck questions today. Wow!']],
  noRoll: [['इस रोल नंबर का कोई बच्चा नहीं मिला।', 'I could not find that roll number.']],
  lucky: [
    ['आज के लकी नाम हैं {names}। अपनी कॉपी दिखाओ!', 'Today’s lucky names are {names}. Show your notebooks!'],
    ['मेरी जादुई पेंसिल ने चुने {names}। कॉपी लेकर आ जाओ!', 'My magic pencil picked {names}. Bring your notebooks!'],
  ],
  luckyOpen: [['लकी चेक साइन-ऑफ बंद होने के बाद खुलेगा।', 'The lucky check opens after sign-off closes.']],
  homework: [['होमवर्क था: {work}।', 'The homework was: {work}.']],
  goal: [['इस हफ़्ते {percent} प्रतिशत काम पूरा हुआ। लक्ष्य {target} प्रतिशत है। इनाम: {reward}!', 'This week {percent} percent is done. The goal is {target} percent. The reward: {reward}!']],
  noDay: [['इससे आगे कोई दिन नहीं है।', 'There is no other day to show.']],
  joke: [
    ['गणित की किताब उदास क्यों थी? क्योंकि उसके पास बहुत सारे सवाल थे!', 'Why was the maths book sad? It had too many problems!'],
    ['पेंसिल ने रबर से क्या कहा? तुम मेरी हर गलती मिटा देते हो, दोस्त!', 'What did the pencil say to the eraser? You always fix my mistakes, friend!'],
    ['टीचर: सबसे तेज़ क्या भागता है? बच्चा: छुट्टी की घंटी के बाद पूरी क्लास!', 'Teacher: What runs the fastest? Child: The whole class after the last bell!'],
    ['कॉपी डॉक्टर के पास क्यों गई? क्योंकि उसके पन्ने मुड़ गए थे!', 'Why did the notebook go to the doctor? It had a bent spine!'],
  ],
  chatOff: [['ये बात मुझे अभी नहीं आती। मुझसे पूछो: किसने होमवर्क किया, लकी चेक, या चुटकुला सुनाओ।', 'I cannot chat about that yet. Ask me: who did homework, lucky check, or tell a joke.']],
  chatDown: [['अभी मेरा दिमाग थोड़ा धीमा चल रहा है। एक मिनट बाद पूछना!', 'My brain is a little slow right now. Ask me again in a minute!']],
};

const last = {};

/** Picks a version other than last time's and fills in the {blanks}. Gives it in both languages: the panel shows English and may speak Hindi. */
export function line(name, values = {}, random = Math.random) {
  const versions = LINES[name];
  let i = Math.floor(random() * versions.length);
  if (versions.length > 1 && i === last[name]) i = (i + 1) % versions.length;
  last[name] = i;
  const [hi, en] = versions[i].map((words) => words.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ''));
  return { hi, en };
}
