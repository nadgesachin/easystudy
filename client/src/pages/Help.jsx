import { Link, useSearchParams } from 'react-router-dom';
import { LangButton, useLang } from '../lang.jsx';
import { Kite, Sky } from '../sky.jsx';

const same = (text) => [text, text];
/** steps: [title, text]; more: [question, answer]. Hindi and English for parents, English for staff. */
const GUIDES = {
  parent: {
    name: ['माता-पिता', 'Parent'],
    title: ['रोज़ दो मिनट का काम', 'Two minutes a day'],
    steps: [
      [['पहली बार जुड़ें', 'Join once'], ['टीचर का QR कोड अपने फ़ोन के कैमरे से स्कैन करें और फेस या फिंगरप्रिंट रजिस्टर करें। कोई पासवर्ड नहीं है।', 'Scan the teacher’s QR code with your own phone camera and register your face or fingerprint. There is no password.']],
      [['होमवर्क देखें', 'Look at the homework'], ['शाम को easyStudy खोलें। हर विषय के लिए बताएँ: खुद किया, मदद से किया, या नहीं हुआ।', 'Open easyStudy in the evening. For each subject say: did it alone, did it with help, or not done.']],
      [['साइन करें', 'Sign'], ['एक बार फेस या फिंगरप्रिंट दें। पूरे दिन का काम एक साथ साइन हो जाता है। सुबह 8 बजे तक का समय है।', 'One face or fingerprint check signs the whole day. You have until 8 in the morning.']],
      [['पतंग दिखाएँ', 'Show the kites'], ['हर पूरे काम की एक पतंग उड़ती है। बच्चे को दिखाएँ और शाबाशी दें।', 'Every finished homework sends up a kite. Show your child and say well done.']],
    ],
    more: [
      [['क्या मुझे जवाब जाँचने हैं?', 'Do I have to check the answers?'], ['नहीं। बस देखिए कि काम हुआ या नहीं। जाँचना टीचर का काम है।', 'No. Only see whether the work was done. Checking it is the teacher’s job.']],
      [['कॉपी की फ़ोटो लगानी ज़रूरी है?', 'Do I have to add a photo of the notebook?'], ['नहीं, साइन ही काफ़ी है। टीचर ने फ़ोटो चालू की हो तो साइन वाले पन्ने पर विषय दबाकर पन्ने की फ़ोटो लगा सकते हैं। सिर्फ़ पन्ना दिखे, बच्चा नहीं। 7 दिन बाद यह मिट जाती है।', 'No, your sign is enough. If the teacher has turned photos on, tap a subject on the page where you sign and add the page. Show only the page, not your child. It is deleted after 7 days.']],
      [['बच्चे को समझ नहीं आया', 'My child did not understand it'], ['"नहीं हुआ" और फिर "समझ नहीं आया" चुनें, और सवाल नंबर लिखें। टीचर को दिख जाएगा, और समझाने पर आपको यहाँ पता चलेगा।', 'Choose “Not done”, then “Did not understand”, and write the question number. The teacher sees it, and you hear here when it was explained.']],
      [['फ़ोन बदल गया या खो गया', 'I have a new phone, or lost the old one'], ['टीचर से कहें कि पुराना फ़ोन हटाकर नया QR कोड दें।', 'Ask the teacher to remove the old phone and give you a new QR code.']],
      [['साइन करना भूल गए', 'I forgot to sign'], ['कोई बात नहीं। यह "साइन नहीं हुआ" गिना जाता है, "काम नहीं किया" नहीं। टीचर कॉपी देखकर ठीक कर देते हैं।', 'It counts as “not signed”, never as “not done”. The teacher looks at the notebook and sets it right.']],
      [['मेरे दो बच्चे हैं', 'I have two children here'], ['दूसरे बच्चे का QR कोड भी इसी फ़ोन से स्कैन करें। दोनों एक जगह दिखेंगे।', 'Scan the second child’s QR code with the same phone. Both then show in one place.']],
      [['iPhone पर रिमाइंडर', 'Reminder on an iPhone'], ['Safari में Share दबाएँ, "Add to Home Screen" चुनें, और easyStudy वहीं से खोलकर रिमाइंडर चालू करें।', 'In Safari tap Share, choose “Add to Home Screen”, open easyStudy from there and turn the reminder on.']],
    ],
  },
  teacher: {
    name: same('Teacher'), title: same('Your day in three taps'),
    steps: [
      [same('Give the homework'), same('Open your class and press Give homework. All subjects go in one form, with a photo if you like. Then send it to the class WhatsApp group with one tap.')],
      [same('In the morning: Daily check'), same('It opens on the right day. Press “The signed ones are fine”, then tap only the children where the notebook says something else.')],
      [same('Open the class panel'), same('The smart screen shows a kite for each child who finished, and Copy Bhai reads it out. Children who did not finish are only a number there. You see the names on your phone.')],
      [same('Look at the stuck questions'), same('When several children did not understand the same question, explain it again and press “I explained it again”. Their parents are told.')],
    ],
    more: [
      [same('How do I start with a new class?'), same('Students, then Add a class list: paste the cells from Excel. Then print the QR slips and hand each parent their own slip at a meeting. Do not send the slips home with the children: whoever scans one becomes the parent.')],
      [same('Some parents have no smartphone'), same('They sign in the paper diary. In the daily check, “Signed in diary: several at once” takes them in together.')],
      [same('Can I see the notebooks before school?'), same('Yes, if parents want to help. Tell them first, then turn on photos under Settings. In the daily check “notebook photos” shows them one by one. Each photo is deleted 7 days after the homework was due.')],
      [same('I made a mistake in the homework'), same('Open the homework and correct it. If parents have already signed, they are asked to look and sign once more.')],
      [same('There is no homework tomorrow'), same('Press “None that day” on your class page. Parents then see that you said so, and nobody waits.')],
      [same('How do I connect the smart screen?'), same('Open the portal on the screen, tap “This is a classroom screen”, and type its code under Settings on your phone. You do this once.')],
      [same('What do I take to the parents’ meeting?'), same('On your class page open Month report. It shows every child and every homework day like a register, and prints on one sheet. Show each family only their own child: tap the name.')],
      [same('I forgot my password'), same('Ask the admin teacher of your school for a new one.')],
    ],
  },
  admin: {
    name: same('School admin'), title: same('Start a school in one afternoon'),
    steps: [
      [same('Add the teachers'), same('Paste all names at once under Teachers and download their logins. Give each teacher their own line and delete the file afterwards.')],
      [same('Add the classes'), same('Choose a class teacher for each class, and subject teachers where others also give homework.')],
      [same('Enter the holidays'), same('Then homework is never due on a day the school is closed.')],
      [same('Look at Today'), same('It lists only the classes that need you: no homework, no teacher, no registered parents.')],
    ],
    more: [
      [same('How do we begin?'), same('With one class for two weeks. Tell the parents at a meeting what is kept and show them the privacy page. Let them register there, with the teacher beside them. After two weeks ask teacher and parents what was hard, and only then add the next class.')],
      [same('What if many parents do not register?'), same('That is normal in the first week. The paper diary goes on, and a missing sign never counts against a child.')],
      [same('A teacher forgot the password'), same('Teachers, then New password. The old one stops working at once.')],
      [same('Can I compare classes?'), same('The report shows numbers for helping, not for ranking. A low number often means that parents are not registered yet.')],
    ],
  },
};

export function Help() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const who = Object.hasOwn(GUIDES, params.get('for') ?? '') ? params.get('for') : 'parent';
  const guide = GUIDES[who];
  const say = who === 'parent' ? t : (_hi, en) => en;
  return (
    <div className="diary"><Sky />
      <header className="cover-top"><Link to="/"><b>easyStudy</b></Link>{who === 'parent' && <LangButton />}</header>
      <nav className="kids" aria-label="Guides">{Object.entries(GUIDES).map(([key, g]) => <button type="button" key={key} aria-current={key === who ? 'true' : undefined} onClick={() => setParams({ for: key }, { replace: true })}>{say(...g.name)}</button>)}</nav>
      <main className="info" key={who}>
        <h1>{say(...guide.title)}</h1>
        <ol className="guide">{guide.steps.map(([title, text], i) => (
          <li key={title[1]} style={{ '--i': i }}><span className="guide-kite"><Kite n={i} tail={false} /><b>{i + 1}</b></span><div><h2>{say(...title)}</h2><p>{say(...text)}</p></div></li>
        ))}</ol>
        <section className="sheet">
          <h2>{say('सवाल और जवाब', 'Questions')}</h2>
          {guide.more.map(([q, a]) => <details key={q[1]}><summary>{say(...q)}</summary><p>{say(...a)}</p></details>)}
        </section>
      </main>
    </div>
  );
}
