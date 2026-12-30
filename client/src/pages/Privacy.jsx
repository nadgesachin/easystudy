import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { errorText, LangButton, useLang } from '../lang.jsx';
import { forgetPhone } from '../Reminder.jsx';
import { Sky } from '../sky.jsx';
import { ErrorNote, useAction, useLoad } from '../ui.jsx';

const PARTS = [
  [['स्कूल यहाँ क्या रखता है', 'What the school keeps here'], [
    ['बच्चे का नाम, रोल नंबर और कक्षा।', 'Your child’s name, roll number and class.'],
    ['आपका नाम, और आप माँ, पिता या अभिभावक हैं।', 'Your name, and whether you are the mother, father or guardian.'],
    ['होमवर्क, आपके जवाब, साइन का समय, और टीचर की जाँच।', 'The homework, your answers, the time you signed and the teacher’s check.'],
    ['अगर आप खुद लगाएँ: कॉपी के पन्ने की फ़ोटो।', 'Only if you add one yourself: a photo of the notebook page.'],
    ['टीचर के मैसेज, और आपने उन्हें खोला या नहीं।', 'Messages from the teacher, and whether you opened them.'],
    ['पढ़ाई में मदद की ज़रूरत हो तो कक्षा की टीचर के छोटे नोट। इन्हें पोर्टल में सिर्फ़ वही टीचर पढ़ सकती हैं।', 'If your child needs help with homework: short notes of the class teacher. In the portal only that teacher can read them.'],
    ['रिमाइंडर चालू करने पर: आपके फ़ोन का नोटिफिकेशन पता।', 'If you turn on the reminder: the address your phone gives for notifications.'],
  ]],
  [['क्या कभी नहीं रखा जाता', 'What is never kept'], [
    ['आपका फेस या फिंगरप्रिंट। वह फ़ोन में ही रहता है। यहाँ सिर्फ़ फ़ोन की एक डिजिटल चाबी आती है।', 'Your face or fingerprint. It stays on your phone. Only a digital key made by the phone comes here.'],
    ['फ़ोन नंबर और लोकेशन। कॉपी की फ़ोटो में फ़ोन जो जगह और समय लिखता है, वह पहले हटा दिया जाता है।', 'Phone number and location. The place and time that a phone writes into a photo are taken out first.'],
    ['बच्चे की फ़ोटो। कृपया सिर्फ़ कॉपी के पन्ने की फ़ोटो लें। गलती से कुछ और आ जाए तो आप या टीचर उसे हटा सकते हैं।', 'Photos of your child. Please take only the notebook page. If something else gets in by mistake, you or the teacher can remove it.'],
    ['कोई विज्ञापन नहीं, और जानकारी किसी को बेची नहीं जाती।', 'There are no advertisements, and nothing is sold to anybody.'],
  ]],
  [['कौन देख सकता है', 'Who can see it'], [
    ['कक्षा की टीचर, और उसी कक्षा के विषय टीचर।', 'The class teacher, and the subject teachers of that class.'],
    ['स्कूल के एडमिन और पोर्टल के मुख्य एडमिन।', 'The admin of the school and the main admin of the portal.'],
    ['कॉपी की फ़ोटो सिर्फ़ कक्षा की टीचर और वह विषय टीचर देखते हैं जिन्होंने होमवर्क दिया। एडमिन और क्लास की स्क्रीन पर यह कभी नहीं दिखती।', 'A notebook photo is seen only by the class teacher and by the subject teacher who gave that homework. The portal never shows it to the admins or on the classroom screen.'],
    ['क्लास की स्क्रीन पर उन बच्चों के नाम आते हैं जिनका काम पूरा है। बाकी की सिर्फ़ गिनती आती है, जब तक टीचर नाम चालू न करें। कारण कभी नहीं दिखते।', 'The classroom screen names the children who finished. For the others it shows a number, unless the teacher turns names on. Reasons are never shown.'],
    ['क्लास की स्क्रीन पर कॉपी भाई से बात करने पर सवाल एक AI सेवा को जाता है। होमवर्क का रिकॉर्ड और बच्चों की सूची कभी नहीं जाती, और सवाल में आए नाम पहले हटाए जाते हैं, हालाँकि कोई अनोखा नाम छूट सकता है। बोलकर पूछने पर आवाज़ ब्राउज़र बनाने वाली कंपनी तक जा सकती है।', 'When the class talks to Copy Bhai on the classroom screen, the question goes to an AI service. The homework record and the list of children never do, and names in the question are taken out first, though an unusual one can be missed. When somebody speaks to it, the sound may go to the maker of the browser.'],
    ['कौन कब अंदर आया और किसने बच्चों की सूची खोली, यह लिखा जाता है, ताकि स्कूल जाँच सके।', 'The portal writes down who signed in and who opened the list of children, so that the school can check.'],
    ['दूसरे माता-पिता आपके बच्चे की जानकारी नहीं देख सकते।', 'Other parents cannot see anything about your child.'],
  ]],
  [['कहाँ और कब तक', 'Where, and for how long'], [
    ['पोर्टल इंटरनेट पर किराए के सर्वर और डेटाबेस पर चलता है, जो भारत के बाहर भी हो सकते हैं।', 'The portal runs on a rented server and database on the internet, which can be outside India.'],
    ['कॉपी की फ़ोटो होमवर्क के दिन के 7 दिन बाद अपने आप मिट जाती है, और बैकअप में नहीं जाती।', 'A notebook photo is deleted by itself 7 days after the homework was due, and is not in the backup.'],
    ['बच्चा स्कूल छोड़े तो टीचर उसे हटाते हैं, और उसका पूरा होमवर्क रिकॉर्ड मिट जाता है। बैकअप की पुरानी फ़ाइल में वह रह सकता है।', 'When a child leaves, the teacher removes them and the whole homework record is deleted. An older backup file can still hold it.'],
  ]],
  [['आपका हक़', 'Your choice'], [
    ['पोर्टल इस्तेमाल करना ज़रूरी नहीं है। डायरी में साइन भी चलता है, और बच्चे को कोई नुकसान नहीं होता।', 'You do not have to use the portal. A sign in the paper diary counts too, and your child loses nothing.'],
    ['कोई जानकारी गलत हो, या उसे देखना या हटवाना हो, तो कक्षा की टीचर या स्कूल के प्रधानाचार्य से कहें।', 'If something is wrong, or you want to see it or have it removed, ask the class teacher or the head of the school.'],
    ['अपनी अनुमति आप कभी भी इसी पेज पर वापस ले सकते हैं।', 'You can take back your permission on this page at any time.'],
  ]],
];

export function Privacy() {
  const { t } = useLang();
  const { data, reload } = useLoad('/auth/me');
  const { data: contact } = useLoad('/contact');
  return (
    <div className="diary"><Sky />
      <header className="cover-top"><Link to="/"><b>easyStudy</b></Link><LangButton /></header>
      <main className="info">
        <h1>{t('आपकी और बच्चे की जानकारी', 'You, your child and your data')}</h1>
        {PARTS.map(([title, rows]) => <section className="sheet" key={title[1]}><h2>{t(...title)}</h2><ul className="notes">{rows.map((r) => <li key={r[1]}>{t(...r)}</li>)}</ul></section>)}
        {contact?.text && <section className="sheet"><h2>{t('किससे पूछें', 'Whom to ask')}</h2><p>{contact.text}</p></section>}
        {data?.parent && <TakeBack name={data.parent.name} onDone={reload} />}
      </main>
    </div>
  );
}

function TakeBack({ name, onDone }) {
  const { t } = useLang();
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useAction();
  const remove = () => run(async () => { await forgetPhone(); await api.del('/parent/me'); await onDone(); });
  return (
    <section className="sheet reminder">
      <h2>{t('अनुमति वापस लें', 'Take back your permission')}</h2>
      <p>{t(`${name}, आपके सभी फ़ोन, रिमाइंडर और कॉपी की फ़ोटो यहाँ से तुरंत हट जाएँगे। बच्चे का होमवर्क रिकॉर्ड स्कूल के पास रहेगा, और आगे से आप डायरी में साइन करेंगे।`, `${name}, all your phones, reminders and notebook photos are removed from here at once. The homework record stays with the school, and from then on you sign in the paper diary.`)}</p>
      <ErrorNote>{error && errorText(error, t)}</ErrorNote>
      {sure
        ? <div className="row"><button type="button" className="btn danger" disabled={busy} onClick={remove}>{t('हाँ, हटा दें', 'Yes, remove me')}</button><button type="button" className="btn outline" onClick={() => setSure(false)}>{t('नहीं', 'No')}</button></div>
        : <button type="button" className="btn outline" onClick={() => setSure(true)}>{t('मेरे फ़ोन हटाएँ', 'Remove my phones')}</button>}
    </section>
  );
}
