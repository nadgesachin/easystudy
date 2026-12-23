import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { dayName, LangButton, useLang } from '../lang.jsx';
import { Dialog, ErrorNote, Goal, Loading, Notebook, STATUS, useAction, useLoad } from '../ui.jsx';

export function Panel() {
  const { id } = useParams();
  const { t, lang } = useLang();
  const [day, setDay] = useState(null);
  const { data, error, reload } = useLoad(`/classes/${id}/panel${day ? `?day=${day}` : ''}`);
  const [showRest, setShowRest] = useState(false);
  const [lucky, setLucky] = useState(false);
  const [activity, setActivity] = useState(null);
  const action = useAction();

  // Keep the list fresh while it hangs on the wall.
  useEffect(() => {
    const timer = setInterval(reload, 60000);
    return () => clearInterval(timer);
  }, [reload]);

  if (!data) return <Loading error={error} signIn="/staff" />;
  if (!data.day) return <div className="panel"><main className="center light"><Notebook /><h1>{t('अभी कोई होमवर्क नहीं है', 'No homework yet')}</h1><Link className="btn accent big" to={`/class/${id}`}>{t('होमवर्क दें', 'Give homework')}</Link></main></div>;

  const done = data.students.filter((s) => s.status === 'done');
  const rest = data.students.filter((s) => s.status === 'not_done' || s.status === 'unsigned');
  const excused = data.students.filter((s) => s.status === 'excused');
  const goTo = (d) => { setShowRest(false); setDay(d); };
  const openLucky = () => action.run(async () => {
    if (!data.lucky) { await api.post(`/classes/${id}/lucky`, { day: data.day }); await reload(); }
    setLucky(true);
  });
  const giveActivity = (student) => {
    const others = data.activities.filter((a) => a !== activity?.text);
    const from = others.length ? others : data.activities;
    setActivity({ student, text: from[Math.floor(Math.random() * from.length)] });
  };

  let line;
  if (data.open) line = t('साइन-ऑफ अभी चालू है। लिस्ट 8 बजे पक्की होगी।', 'Sign-off is still open. The list is final at 8 AM.');
  else if (!rest.length) line = t('कमाल कर दिया! सबका होमवर्क पूरा।', 'Amazing! Everyone finished.');
  else if (done.length >= rest.length) line = t(`शाबाश! ${done.length} बच्चों ने होमवर्क पूरा किया।`, `Well done! ${done.length} children finished their homework.`);
  else line = t('चलो, कल इससे अच्छा करके दिखाते हैं!', 'Let’s do better tomorrow!');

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
          <p className="bubble">{line}</p>
          <Notebook mood={done.length >= rest.length ? 'happy' : 'calm'} />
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
            <ul className="names">{done.map((s) => <li key={s.id} className="done"><i>{s.rollNo}</i>{s.name}</li>)}</ul>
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
          <div className="panel-actions">
            <button type="button" className="btn accent big" disabled={data.open || action.busy} onClick={openLucky}>{t('लकी चेक', 'Lucky check')}</button>
            {rest.length > 0 && <button type="button" className="btn light big" onClick={() => setShowRest(!showRest)}>{showRest ? t('बाकी नाम छुपाओ', 'Hide the rest') : t('बाकी नाम दिखाओ', 'Show the rest')}</button>}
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
        <Dialog wide title={activity.student.name} onClose={() => setActivity(null)}>
          <p className="activity">{activity.text}</p>
          <button type="button" className="btn outline big" onClick={() => giveActivity(activity.student)}>{t('एक्टिविटी बदलो', 'Change activity')}</button>
        </Dialog>
      )}
    </div>
  );
}
