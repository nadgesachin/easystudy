// What the bot says by itself. Each entry has a few versions, so it does not sound the same every day.
const LINES = {
  hello: [
    ['नमस्ते! मैं हूँ कॉपी भाई। मेरे पन्नों में सबका हिसाब है!', 'Hello! I am Copy Bhai. My pages know everything!'],
    ['नमस्ते क्लास! कॉपी भाई हाज़िर है। चलो, होमवर्क देखते हैं!', 'Hello class! Copy Bhai is here. Let’s look at the homework!'],
  ],
  count: [
    ['{total} में से {n} बच्चों की पतंग उड़ चुकी है। काम बाकी: {left}। घर से साइन बाकी: {unsigned}।', '{n} of {total} kites are up. Still to finish: {left}. No sign from home: {unsigned}.'],
    ['मेरी गिनती पक्की है! पूरा किया: {n}। काम बाकी: {left}। साइन बाकी: {unsigned}।', 'I counted twice! Finished: {n}. Still to finish: {left}. No sign from home: {unsigned}.'],
  ],
  thanks: [
    ['अरे, दोस्ती में धन्यवाद कैसा! मुझे तो बस साफ़ पन्ने चाहिए।', 'No need to thank a friend! Clean pages are all I ask for.'],
    ['धन्यवाद तो पूरी क्लास का! इतनी मेहनत जो करती है।', 'Thank the class! They do all the hard work.'],
  ],
  who: [
    ['मैं कॉपी भाई हूँ! इस क्लास की बोलती हुई कॉपी। होमवर्क याद रखना मेरा काम है।', 'I am Copy Bhai, the talking notebook of this class. I remember the homework!'],
    ['नाम है कॉपी भाई! ऊपर से जिल्द, अंदर से दोस्त।', 'The name is Copy Bhai! A cover outside, a friend inside.'],
  ],
  how: [
    ['मैं एकदम नया-नकोर! एक भी पन्ना नहीं मुड़ा। आप सब कैसे हो?', 'Fresh as a new notebook, not one bent page! How are you all?'],
    ['पतंगें देखकर दिल खुश है! चलो, आज और ऊँचा उड़ते हैं।', 'Happy to see the kites! Let’s fly higher today.'],
  ],
  help: [
    ['मुझसे पूछो: किसने होमवर्क किया, कितने बाकी हैं, लकी चेक करो, एक मिशन दो, या चुटकुला सुनाओ।', 'Ask me: who did the homework, how many are left, lucky check, give a mission, or tell a joke.'],
  ],
  bye: [
    ['अलविदा दोस्तो! कल फिर मिलेंगे, पूरे होमवर्क के साथ!', 'Goodbye, friends! See you again, with all the homework done!'],
    ['टाटा! मेरे पन्ने कल तक आराम करेंगे।', 'Bye bye! My pages will rest now.'],
  ],
  praiseAll: [
    ['पूरी क्लास के लिए ज़ोरदार तालियाँ! मेहनत करने वाले सब सितारे हैं!', 'A big clap for the whole class! Everyone who tries is a star!'],
    ['शाबाश मेरी प्यारी क्लास! एक साथ बोलो, हम कर सकते हैं!', 'Well done, my dear class! Say it together: we can do it!'],
  ],
  tapKite: [['शाबाशी देने के लिए आसमान में किसी पतंग को छुओ, या मुझे उसका नाम फिर से बताओ!', 'To praise someone, tap a kite in the sky, or tell me the name again!']],
  voice_hi: [['ठीक है! अब मैं हिंदी में बोलूँगा।', 'Okay! I will speak Hindi now.']],
  voice_en: [['ठीक है! अब मैं अंग्रेज़ी में बोलूँगा।', 'Okay! I will speak English now.']],
  // Said in the other language, because the one asked for has no voice.
  missing_hi: [['इस पैनल में हिंदी आवाज़ नहीं है। ऊपर बॉट वॉइस दबाकर देखो, कैसे जोड़ते हैं।', 'No Hindi voice here yet. Tap Bot voice to add one.']],
  missing_en: [['इस पैनल में अंग्रेज़ी आवाज़ नहीं है। ऊपर बॉट वॉइस दबाकर देखो, कैसे जोड़ते हैं।', 'No English voice here yet. Tap Bot voice to add one.']],
  slower: [['ठीक है, अब मैं आराम से बोलूँगा।', 'Okay, I will speak slowly now.']],
  slowest: [['इससे धीरे बोला तो मुझे नींद आ जाएगी!', 'Any slower and I will fall asleep!']],
  faster: [['ठीक है, अब मैं थोड़ा तेज़ बोलूँगा।', 'Okay, I will speak a little faster now.']],
  fastest: [['इससे तेज़ बोला तो मेरे पन्ने उड़ जाएँगे!', 'Any faster and my pages will fly away!']],
  louder: [['मैं पूरा ज़ोर लगा रहा हूँ! पैनल की आवाज़ बढ़ा दो।', 'This is my loudest! Please turn up the volume of the panel.']],
  tryVoice: [['नमस्ते! मैं कॉपी भाई हूँ। क्या मेरी आवाज़ साफ़ आ रही है?', 'Hello! I am Copy Bhai. Can you hear me clearly?']],
  // {teamHi} and {answerHi} go into the Hindi line, {teamEn} and {answerEn} into the English one.
  games: [['चलो खेलते हैं! पहेली, नंबर क्विज़ या अंताक्षरी?', 'Let’s play! Riddles, number quiz or antakshari?']],
  turn: [
    ['टीम {teamHi}, तैयार? {askHi}', '{teamEn} team, ready? {askEn}'],
    ['अब बारी है टीम {teamHi} की! {askHi}', 'Now it is the {teamEn} team! {askEn}'],
  ],
  hint: [['लो, एक इशारा। {hintHi}', 'Here is a hint. {hintEn}']],
  noHint: [['इसमें इशारा नहीं है। मिलकर सोचो!', 'There is no hint for this one. Think together!']],
  right: [
    ['शाबाश टीम {teamHi}! जवाब है {answerHi}। एक पॉइंट तुम्हारा!', 'Well done, {teamEn} team! The answer: {answerEn}. One point for you!'],
    ['एकदम सही! {answerHi}। टीम {teamHi} की पतंग ऊपर चली!', 'Quite right! {answerEn}. The {teamEn} kite goes up!'],
  ],
  rightWord: [
    ['वाह टीम {teamHi}! एक पॉइंट तुम्हारा!', 'Wow, {teamEn} team! One point for you!'],
    ['क्या बात है! टीम {teamHi} की पतंग ऊपर चली!', 'Lovely! The {teamEn} kite goes up!'],
  ],
  wrong: [
    ['कोई बात नहीं! जवाब था {answerHi}। अगली बार पक्का!', 'No problem! The answer: {answerEn}. Next time you will get it!'],
    ['अच्छी कोशिश! सही जवाब है {answerHi}।', 'Good try! The right answer: {answerEn}.'],
  ],
  wrongWord: [['कोई बात नहीं! ऐसा बोल सकते थे: {answerHi}।', 'No problem! You could have said: {answerEn}.']],
  wins: [
    ['टीम {teamHi} जीत गई! और दूसरी टीम ने भी कमाल खेला। सबके लिए तालियाँ!', 'The {teamEn} team wins! And the other team played so well. A clap for everyone!'],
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
  noQuestion: [
    ['आज कोई अटका हुआ सवाल नहीं है। वाह!', 'No stuck questions today. Wow!'],
    ['आज कोई कहीं नहीं अटका! अगर अटको, तो घर पर ज़रूर बताना।', 'Nobody was stuck today! If you ever are, say so at home.'],
  ],
  noRoll: [['इस रोल नंबर का कोई बच्चा नहीं मिला।', 'I could not find that roll number.']],
  lucky: [
    ['आज के लकी नाम हैं {names}। अपनी कॉपी दिखाओ!', 'Today’s lucky names are {names}. Show your notebooks!'],
    ['मेरी जादुई पेंसिल ने चुने {names}। कॉपी लेकर आ जाओ!', 'My magic pencil picked {names}. Bring your notebooks!'],
  ],
  luckyOpen: [['लकी चेक साइन-ऑफ बंद होने के बाद खुलेगा।', 'The lucky check opens after sign-off closes.']],
  homework: [
    ['होमवर्क था: {work}।', 'The homework was: {work}.'],
    ['मेरे पन्ने पर लिखा है: {work}।', 'My page says: {work}.'],
  ],
  goal: [
    ['इनाम है: {reward}! अभी {percent} प्रतिशत हुआ है, और पहुँचना है {target} तक।', 'The reward is: {reward}! We are at {percent} percent and want to reach {target}.'],
    ['इस हफ़्ते {percent} प्रतिशत काम पूरा हुआ। लक्ष्य {target} प्रतिशत है। इनाम: {reward}!', 'This week {percent} percent is done. The goal is {target} percent. The reward: {reward}!'],
  ],
  noDay: [['इससे आगे कोई दिन नहीं है।', 'There is no other day to show.']],
  joke: [
    ['गणित की किताब उदास क्यों थी? क्योंकि उसके पास बहुत सारे सवाल थे!', 'Why was the maths book sad? It had too many problems!'],
    ['पेंसिल ने रबर से क्या कहा? तुम मेरी हर गलती मिटा देते हो, दोस्त!', 'What did the pencil say to the eraser? You always fix my mistakes, friend!'],
    ['टीचर: सबसे तेज़ क्या भागता है? बच्चा: छुट्टी की घंटी के बाद पूरी क्लास!', 'Teacher: What runs the fastest? Child: The whole class after the last bell!'],
    ['कॉपी डॉक्टर के पास क्यों गई? क्योंकि उसके पन्ने मुड़ गए थे!', 'Why did the notebook go to the doctor? It had a bent spine!'],
    ['घड़ी को क्लास से बाहर क्यों भेजा? वो बहुत टिक-टिक कर रही थी!', 'Why was the clock sent out of the class? It was ticking too much!'],
    ['शून्य ने आठ से क्या कहा? वाह, क्या बेल्ट है!', 'What did zero say to eight? Nice belt!'],
    ['केला डॉक्टर के पास क्यों गया? उसका छिलका ठीक नहीं था!', 'Why did the banana go to the doctor? It was not peeling well!'],
    ['किताब को ठंड क्यों नहीं लगती? वो हमेशा जिल्द पहनती है!', 'Why is a book never cold? It always wears its cover!'],
    ['मछली पढ़ाई में तेज़ क्यों होती है? वो हमेशा अपने स्कूल के साथ रहती है!', 'Why are fish so clever? They are always in a school!'],
  ],
  chatOff: [['ये बात मुझे अभी नहीं आती। मुझसे पूछो: किसने होमवर्क किया, कितने बाकी हैं, या चुटकुला सुनाओ।', 'I cannot chat about that yet. Ask me: who did the homework, how many are left, or tell a joke.']],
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
