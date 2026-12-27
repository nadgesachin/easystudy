import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { understand } from '../bot/commands.js';
import { line } from '../bot/lines.js';
import { canListen, hush, listen, say, useHasVoice } from '../bot/speech.js';
import { dayName, LangButton, useLang } from '../lang.jsx';
import { Dialog, ErrorNote, Goal, Loading, Notebook, STATUS, useAction, useLoad } from '../ui.jsx';

const HISTORY = 6;

export function Panel() {
  const { id } = useParams();
  const { t, lang } = useLang();
  const [day, setDay] = useState(null);
  const { data, error, reload } = useLoad(`/classes/${id}/panel${day ? `?day=${day}` : ''}`);
  const [showRest, setShowRest] = useState(false);
  const [lucky, setLucky] = useState(false);
  const [activity, setActivity] = useState(null);
  const [said, setSaid] = useState(null);
  const [talking, setTalking] = useState(false);
  const [ear, setEar] = useState(null);
  const [text, setText] = useState('');
  const history = useRef([]);
  const given = useRef(new Set());
  const action = useAction();
  const hasVoice = useHasVoice(lang);

  const quiet = () => { hush(); setTalking(false); };

  // Keep the list fresh while it hangs on the wall.
  useEffect(() => {
    const timer = setInterval(reload, 60000);
    return () => clearInterval(timer);
  }, [reload]);
  useEffect(() => hush, []);
  useEffect(() => () => ear?.stop(), [ear]);
  // A new day or language starts clean.
  useEffect(() => { quiet(); setSaid(null); setShowRest(false); given.current.clear(); }, [data?.day, lang]);

  if (!data) return <Loading error={error} signIn="/staff" />;
  if (!data.day) return <div className="panel"><main className="center light"><Notebook /><h1>{t('अभी कोई होमवर्क नहीं है', 'No homework yet')}</h1><Link className="btn accent big" to={`/class/${id}`}>{t('होमवर्क दें', 'Give homework')}</Link></main></div>;

  const done = data.students.filter((s) => s.status === 'done');
  const rest = data.students.filter((s) => s.status === 'not_done' || s.status === 'unsigned');
  const excused = data.students.filter((s) => s.status === 'excused');
  const namesOf = (list) => list.map((s) => s.name).join(', ');

  const speak = async (words, show = words) => {
    setSaid(show);
    setTalking(true);
    if (await say(words, { rate: 0.95, pitch: 1.25 })) setTalking(false);
  };
  // The names are already on the screen, so the bubble shows "…" where the voice reads them.
  const tell = (name, { names, ...values } = {}) => {
    const words = line(name, lang, { ...values, names: '{names}' });
    return speak(words.replace('{names}', names), names?.length > 60 ? words.replace('{names}', '…').replace('…।', '…').replace('….', '…') : undefined);
  };

  const readDone = () => {
    if (data.open) return tell('open');
    if (!done.length) return tell('none');
    if (!rest.length) return tell('allDone');
    return tell('done', { n: done.length, names: namesOf(done) });
  };
  const readRest = () => {
    if (data.open) return tell('open');
    if (!rest.length) return tell('allDone');
    setShowRest(true);
    return tell('rest', { names: namesOf(rest) });
  };
  const giveActivity = (student) => {
    const others = data.activities.filter((a) => a !== activity?.text);
    const from = others.length ? others : data.activities;
    const text = from[Math.floor(Math.random() * from.length)];
    given.current.add(student.id);
    setActivity({ student, text });
    return tell('activity', { name: student.name.split(' ')[0], activity: text });
  };
  const praise = (student) => tell('praise', { name: student.name.split(' ')[0] });
  const praiseFor = (rollNo) => {
    if (!rollNo) return done.length ? praise(done[Math.floor(Math.random() * done.length)]) : tell('none');
    const student = data.students.find((s) => s.rollNo === rollNo);
    return student ? praise(student) : tell('noRoll');
  };
  const activityFor = (rollNo) => {
    if (rollNo) {
      const student = data.students.find((s) => s.rollNo === rollNo);
      return student ? giveActivity(student) : tell('noRoll');
    }
    if (data.open) return tell('open');
    if (!rest.length) return tell('allDone');
    return giveActivity(rest.find((s) => !given.current.has(s.id)) ?? rest[0]);
  };
  const openLucky = () => action.run(async () => {
    if (data.open) { tell('luckyOpen'); return; }
    const picks = data.lucky ?? await api.post(`/classes/${id}/lucky`, { day: data.day });
    if (!data.lucky) await reload();
    setLucky(true);
    tell('lucky', { names: namesOf(picks) });
  });
  const goTo = (d) => (d ? setDay(d) : tell('noDay'));

  const chat = (words) => action.run(async () => {
    if (!data.chat) { tell('chatOff'); return; }
    setSaid(t('सोच रहा हूँ…', 'Thinking…'));
    try {
      const { reply } = await api.post(`/classes/${id}/chat`, { text: words, day: data.day, history: history.current });
      history.current = [...history.current, { from: 'teacher', text: words }, { from: 'bot', text: reply }].slice(-HISTORY);
      speak(reply);
    } catch (e) {
      if (e.status === 401) throw e;
      tell('chatDown');
    }
  });

  const ask = (words) => {
    const command = understand(words);
    switch (command.type) {
      case 'stop': return quiet();
      case 'hello': return tell('hello');
      case 'done': return readDone();
      case 'rest': return readRest();
      case 'hideRest': return setShowRest(false);
      case 'lucky': return openLucky();
      case 'activity': return activityFor(command.rollNo);
      case 'praise': return praiseFor(command.rollNo);
      case 'homework': return tell('homework', { work: data.homework.map((h) => `${h.subject}, ${h.title}`).join('. ') });
      case 'goal': return tell('goal', data.goal);
      case 'previous': return goTo(data.previousDay);
      case 'next': return goTo(data.nextDay);
      case 'joke': return tell('joke');
      default: return chat(words);
    }
  };
  const send = (event) => {
    event.preventDefault();
    const words = text.trim();
    if (!words) return;
    setText('');
    ask(words);
  };
  const hear = async () => {
    if (ear) { ear.stop(); return; }
    quiet();
    setSaid(t('सुन रहा हूँ, बोलिए…', 'I am listening…'));
    let words = '';
    try {
      const listening = listen(lang);
      setEar(listening);
      words = await listening.heard;
      setSaid(words ? `“${words}”` : t('कुछ सुनाई नहीं दिया। दोबारा बोलिए।', 'I did not hear anything. Please try again.'));
    } catch {
      setSaid(t('माइक नहीं चल रहा। माइक की इजाज़त देखें या लिखकर पूछें।', 'The microphone is not working. Check its permission, or type.'));
    } finally {
      setEar(null);
    }
    if (words) ask(words);
  };

  let greeting;
  if (data.open) greeting = t('साइन-ऑफ अभी चालू है। लिस्ट 8 बजे पक्की होगी।', 'Sign-off is still open. The list is final at 8 AM.');
  else if (!rest.length) greeting = t('कमाल कर दिया! सबका होमवर्क पूरा।', 'Amazing! Everyone finished.');
  else if (done.length >= rest.length) greeting = t(`शाबाश! ${done.length} बच्चों ने होमवर्क पूरा किया।`, `Well done! ${done.length} children finished their homework.`);
  else greeting = t('चलो, कल इससे अच्छा करके दिखाते हैं!', 'Let’s do better tomorrow!');

  return (
    <div className="panel">
      <header className="panel-top">
        <Link to={`/class/${id}`} className="brand">← <b>easyStudy</b></Link>
        <div className="row">
          <button type="button" className="btn ghost-light" disabled={!data.previousDay} onClick={() => goTo(data.previousDay)}>{t('← पिछला दिन', '← Previous day')}</button>
          <button type="button" className="btn ghost-light" disabled={!data.nextDay} onClick={() => goTo(data.nextDay)}>{t('अगला दिन →', 'Next day →')}</button>
          <LangButton />
        </div>
      </header>
      <div className="panel-body">
        <aside>
          <p className="bubble" role="status">{said ?? greeting}</p>
          <Notebook mood={done.length >= rest.length ? 'happy' : 'calm'} talking={talking} />
          {talking
            ? <button type="button" className="btn light big" onClick={quiet}>{t('चुप', 'Stop')}</button>
            : <button type="button" className="btn accent big" onClick={readDone}>{t('लिस्ट सुनाओ', 'Read the list')}</button>}
          {!hasVoice && <small className="light-note">{t('इस पैनल में हिंदी आवाज़ नहीं है, इसलिए बोट सिर्फ़ लिखकर बताएगा। डिवाइस की Text-to-speech सेटिंग में हिंदी जोड़ें।', 'This panel has no English voice, so the bot only writes. Add one in the device’s text-to-speech settings.')}</small>}
          <Goal goal={data.goal} t={t} />
        </aside>
        <main>
          <div className="label wide-label">
            <h1>{t('कक्षा', 'Class')} {data.className}</h1>
            <p><b>{dayName(data.day, lang)}</b> <span>{data.homework.map((h) => h.subject).join(', ')}</span></p>
          </div>
          <ErrorNote>{action.error && (action.error.code === 'no_one' ? t('अभी किसी का होमवर्क पूरा नहीं है', 'No one has finished yet') : action.error.message)}</ErrorNote>
          <section>
            <h2>{t('होमवर्क किया', 'Homework done')} <b>{done.length}</b></h2>
            <ul className="names">{done.map((s) => <li key={s.id} className="done"><button type="button" onClick={() => praise(s)}><i>{s.rollNo}</i>{s.name}</button></li>)}</ul>
          </section>
          {showRest && (
            <section>
              <h2>{t('अभी बाकी है', 'Still to finish')} <b>{rest.length}</b></h2>
              <ul className="names">{rest.map((s) => (
                <li key={s.id} className={s.status}><button type="button" onClick={() => giveActivity(s)}><i>{s.rollNo}</i>{s.name}<small>{t(...STATUS[s.status])}</small></button></li>
              ))}</ul>
              {rest.length > 0 && <p>{t('मज़ेदार एक्टिविटी के लिए नाम पर टैप करें', 'Tap a name for a fun activity')}</p>}
            </section>
          )}
          {excused.length > 0 && <p>{t('छूट', 'Excused')}: {excused.map((s) => s.name).join(', ')}</p>}
          <div className="dock">
            <div className="panel-actions">
              <button type="button" className="btn accent big" disabled={data.open || action.busy} onClick={openLucky}>{t('लकी चेक', 'Lucky check')}</button>
              {rest.length > 0 && <button type="button" className="btn light big" onClick={() => (showRest ? setShowRest(false) : readRest())}>{showRest ? t('बाकी नाम छुपाओ', 'Hide the rest') : t('बाकी नाम दिखाओ', 'Show the rest')}</button>}
              <button type="button" className="btn light big" onClick={() => tell('joke')}>{t('चुटकुला', 'Joke')}</button>
            </div>
            <form className="ask" onSubmit={send}>
              {canListen && <button type="button" className={`btn big ${ear ? 'danger' : 'accent'}`} onClick={hear}>{ear ? t('रुको', 'Stop') : t('बोलकर पूछो', 'Speak')}</button>}
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label={t('कॉपी भाई से पूछो', 'Ask Copy Bhai')} placeholder={t('कॉपी भाई से पूछो: किसने होमवर्क नहीं किया?', 'Ask Copy Bhai: who did not do homework?')} />
              <button type="submit" className="btn light big" disabled={action.busy || !text.trim()}>{t('पूछो', 'Ask')}</button>
              {canListen && <small className="light-note">{t('बोली हुई बात समझने के लिए ब्राउज़र आवाज़ को अपनी कंपनी के सर्वर पर भेज सकता है।', 'To understand speech, the browser may send the sound to its maker’s servers.')}</small>}
            </form>
          </div>
        </main>
      </div>

      {lucky && data.lucky && (
        <Dialog wide title={t('आज के लकी नाम! कॉपी दिखाओ', 'Today’s lucky names! Show your notebooks')} onClose={() => setLucky(false)}>
          <div className="lucky">{data.lucky.map((s) => (
            <div key={s.id} className={s.result ?? ''}>
              <i>{s.rollNo}</i><strong>{s.name}</strong>
              {[['passed', t('कॉपी सही है', 'Notebook is fine')], ['failed', t('होमवर्क नहीं मिला', 'Homework missing')]].map(([result, name]) => (
                <button type="button" key={result} className="btn outline" aria-pressed={s.result === result} disabled={action.busy}
                  onClick={() => action.run(async () => { await api.put(`/classes/${id}/lucky/${s.id}`, { day: data.day, result }); await reload(); })}>{name}</button>
              ))}
            </div>
          ))}</div>
          <ErrorNote>{action.error?.message}</ErrorNote>
        </Dialog>
      )}
      {activity && (
        <Dialog wide title={activity.student.name} onClose={() => { quiet(); setActivity(null); }}>
          <p className="activity">{activity.text}</p>
          <button type="button" className="btn outline big" onClick={() => giveActivity(activity.student)}>{t('एक्टिविटी बदलो', 'Change activity')}</button>
        </Dialog>
      )}
    </div>
  );
}
