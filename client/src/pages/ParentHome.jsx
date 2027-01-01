import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { startAuthentication } from '@simplewebauthn/browser';
import { api } from '../api.js';
import { canSpeak, hush, say } from '../bot/speech.js';
import { dayName, errorText, LangButton, timeText, useLang } from '../lang.jsx';
import { CountUp, ProgressView, SubjectIcon, subjectLook } from '../fx.jsx';
import { Icon } from '../icons.jsx';
import { forgetPhone, Reminder } from '../Reminder.jsx';
import { Kite, Sky } from '../sky.jsx';
import { ErrorNote, Loading, Notebook, useAction, useLoad } from '../ui.jsx';
import { InstallCard } from '../install.jsx';
import { Deck } from './Deck.jsx';
import { KidView } from './KidView.jsx';

export function ParentHome() {
  const { data, error, reload } = useLoad('/parent/home');
  const [childId, setChildId] = useState(null);
  const { t } = useLang();
  if (error?.status === 401) return <ParentSignIn onDone={reload} />;
  if (!data) return <Loading error={error} />;
  const child = data.children.find((c) => c.id === childId) ?? data.children[0];
  const signOut = async () => { await forgetPhone(); await api.post('/auth/logout', { kind: 'parent' }); reload(); };
  return (
    <div className="diary">
      <Sky />
      <header className="cover-top"><b>easyStudy</b><div className="row"><LangButton /><button type="button" className="btn ghost-light" onClick={signOut}>{t('बाहर निकलें', 'Sign out')}</button></div></header>
      {data.children.length > 1 && (
        <nav className="kids" aria-label={t('बच्चे', 'Children')}>{data.children.map((c) => <button type="button" key={c.id} aria-current={c.id === child.id ? 'true' : undefined} onClick={() => setChildId(c.id)}>{c.name}</button>)}</nav>
      )}
      {child ? <Child key={child.id} child={child} reload={reload} /> : <main><section className="sheet"><p>{t('इस फ़ोन पर कोई बच्चा नहीं जुड़ा है। टीचर से बात करें।', 'No child is linked to this phone. Please talk to the teacher.')}</p></section></main>}
    </div>
  );
}

function ParentSignIn({ onDone }) {
  const { t } = useLang();
  const { busy, error, run } = useAction();
  const signIn = () => run(async () => {
    const { challengeId, options } = await api.post('/parent/login/options');
    await api.post('/parent/login/verify', { challengeId, response: await startAuthentication({ optionsJSON: options }) });
    await onDone();
  });
  return (
    <div className="cover"><Sky />
      <header className="cover-top"><b>easyStudy</b><LangButton /></header>
      <main className="cover-main">
        <Notebook />
        <div className="label">
          <h1>{t('नमस्ते!', 'Hello!')}</h1>
          <p>{t('अपने फेस या फिंगरप्रिंट से खोलें।', 'Open with your face or fingerprint.')}</p>
          <ErrorNote>{error && errorText(error, t)}</ErrorNote>
          <button type="button" className="btn primary big" disabled={busy} onClick={signIn}>{t('खोलें', 'Open')}</button>
          <p className="foot-links"><Link to="/help?for=parent">{t('मदद', 'Help')}</Link><Link to="/privacy">{t('प्राइवेसी', 'Privacy')}</Link></p>
          <small>{t('पहली बार? बच्चे की टीचर से QR कोड लें।', 'First time? Get a QR code from your child’s teacher.')}</small>
        </div>
      </main>
    </div>
  );
}

function Child({ child, reload }) {
  const { t, lang } = useLang();
  const [params, setParams] = useSearchParams();
  // A notification opens the page it is about.
  const [tab, setTab] = useState(() => (['progress', 'messages'].includes(params.get('tab')) ? params.get('tab') : 'today'));
  const unread = child.notices.filter((n) => !n.seen).length;
  const [dueOn, setDueOn] = useState(null);
  const [kid, setKid] = useState(false);
  const { data: progress, error, reload: reloadProgress } = useLoad(`/parent/children/${child.id}/progress`);
  const day = child.days.find((d) => d.dueOn === dueOn) ?? child.days.find((d) => d.items.some((i) => !i.signedAt)) ?? child.days.at(-1);
  useEffect(() => {
    if (tab !== 'messages' || !unread) return;
    // If this fails, the messages simply count as unread until the next visit.
    api.post(`/parent/children/${child.id}/seen`).then(reload).catch(() => {});
  }, [tab, unread, child.id, reload]);
  // The day stays on the screen after signing, so the parent sees that it worked.
  const refresh = () => { setDueOn(day?.dueOn ?? null); return reloadAll(); };
  const reloadAll = () => Promise.all([reload(), reloadProgress()]);
  // The newest unread message waits on the first page, so a parent who opens only that page still sees it.
  const news = child.notices.find((n) => !n.seen);
  const tabs = [['today', t('आज', 'Today'), 'homework'], ['progress', t('प्रोग्रेस', 'Progress'), 'progress'], ['messages', t('मैसेज', 'Messages'), 'messages']];
  return (
    <>
      <section className="child-head">
        <div><h1>{child.name}</h1><p>{t('कक्षा', 'Class')} {child.className}, {child.school}</p></div>
        {progress && progress.streak > 0 && <p className="flame"><b><CountUp to={progress.streak} /></b><span>{t('दिन लगातार', progress.streak === 1 ? 'day in a row' : 'days in a row')}</span></p>}
      </section>
      <main key={tab}>
        {tab === 'today' && (
          <>
            {child.explained.length > 0 && (
              <section className="good-news"><Icon name="check" /><div><h2>{t('टीचर ने फिर से समझा दिया', 'The teacher explained it again')}</h2>{child.explained.map((e) => <p key={e.id}><b>{e.subject}</b> {e.stuck || e.title}</p>)}<p>{t('आज घर पर एक बार और कोशिश कराएँ।', 'Let your child try it once more at home today.')}</p></div></section>
            )}
            {news && <button type="button" className="news" onClick={() => setTab('messages')}><Icon name="messages" /><span>{news.text}</span></button>}
            {day ? (
              <>
                <div className="day-pick">
                  {child.days.length > 1
                    ? child.days.map((d) => <button type="button" key={d.dueOn} aria-pressed={d === day} onClick={() => setDueOn(d.dueOn)}><DayLabel day={d.dueOn} signed={d.items.every((i) => i.signedAt)} /></button>)
                    : <h2 className="pill">{dayName(day.dueOn, lang)} {t('के लिए', 'homework')}</h2>}
                </div>
                <Deck key={day.dueOn} child={child} day={day} reload={refresh} />
              </>
            ) : <section className="sheet empty"><Notebook />{child.free.length ? <><h2>{t(`${dayName(child.free[0], lang)} के लिए कोई होमवर्क नहीं है`, `No homework for ${dayName(child.free[0])}`)}</h2><p>{t('टीचर ने बताया है। आज खेलने का दिन है!', 'The teacher said so. Time to play!')}</p></> : <><h2>{t('अभी कोई होमवर्क नहीं आया है', 'No homework here yet')}</h2><p>{t('टीचर के होमवर्क देते ही यहाँ दिखेगा।', 'It will show here as soon as the teacher gives it.')}</p></>}</section>}
            {progress && <button type="button" className="show-kid" onClick={() => setKid(true)}><Kite n={2} tail={false} /><span><b>{t('बच्चे को दिखाएँ', 'Show your child')}</b><small>{t('उनकी पतंगें और शाबाशी', 'Their kites and a well done')}</small></span></button>}
            <Reminder />
            <InstallCard />
            <p className="foot-links pill"><Link to="/help?for=parent">{t('मदद', 'Help')}</Link><Link to="/privacy">{t('प्राइवेसी', 'Privacy')}</Link></p>
          </>
        )}
        {tab === 'progress' && (
          <>
            <section className="sheet field-sheet"><h2>{t('पिछले 5 हफ़्ते', 'The last 5 weeks')}</h2>{progress ? <ProgressView progress={progress} name={child.name.split(' ')[0]} t={t} lang={lang} /> : <p role={error ? 'alert' : 'status'}>{error ? errorText(error, t) : t('रुकिए…', 'Please wait…')}</p>}</section>
            {child.pending.length > 0 && (
              <section className="sheet">
                <h2>{t('पुराना बाकी काम', 'Older work to finish')}</h2>
                <p>{t('पूरा करके टीचर को दिखाएँ, फिर ये यहाँ से हट जाएगा।', 'Finish it and show the teacher. It then leaves this list.')}</p>
                <ul className="older">{child.pending.slice(0, 5).map((p) => <Pending key={p.id} item={p} />)}</ul>
                {child.pending.length > 5 && <details><summary>{t(`और ${child.pending.length - 5}`, `${child.pending.length - 5} more`)}</summary><ul className="older">{child.pending.slice(5).map((p) => <Pending key={p.id} item={p} />)}</ul></details>}
              </section>
            )}
          </>
        )}
        {tab === 'messages' && (
          <section className="sheet">
            <h2>{t('टीचर के मैसेज', 'Messages from the teacher')}</h2>
            {child.notices.length ? <Messages notices={child.notices} child={child} /> : <div className="empty"><Notebook /><p>{t('अभी कोई मैसेज नहीं है। टीचर कुछ भेजेंगे तो यहीं दिखेगा।', 'No messages yet. What the teacher sends will show here.')}</p></div>}
          </section>
        )}
      </main>
      <nav className="tabbar" aria-label={t('पेज', 'Pages')}>{tabs.map(([key, name, icon]) => (
        <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); if (params.has('tab')) setParams({}, { replace: true }); window.scrollTo(0, 0); }}><Icon name={icon} /><span>{name}{key === 'messages' && unread > 0 && <em className="dot">{unread}<span className="sr"> {t('नए', 'new')}</span></em>}</span></button>
      ))}</nav>
      {kid && <KidView child={child} progress={progress} onClose={() => setKid(false)} />}
    </>
  );
}

/** The weekday large, the date small, and a tick once the day is signed. */
function DayLabel({ day, signed }) {
  const { t, lang } = useLang();
  const part = (options) => new Date(`${day}T00:00:00Z`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { ...options, timeZone: 'UTC' });
  return <><b>{part({ weekday: 'long' })}</b><small>{part({ day: 'numeric', month: 'short' })}{signed && <><Icon name="check" /><span className="sr">{t('साइन हो गया', 'Signed')}</span></>}</small></>;
}

function Pending({ item }) {
  const { t, lang } = useLang();
  return <li className={subjectLook(item.subject).tone}><span className="book"><SubjectIcon name={item.subject} /></span><div><b>{item.subject}</b><p>{item.title}</p><small>{dayName(item.dueOn, lang)}{item.away && `. ${t('बच्चा उस दिन नहीं था या बीमार था', 'Missed while absent or ill')}`}</small></div></li>;
}

function Messages({ notices, child }) {
  const { t, lang } = useLang();
  useEffect(() => hush, []);
  return (
    <ul className="notices">{notices.map((n) => (
      <li key={n.id}><div className="row between"><p>{n.text}</p>{canSpeak && <button type="button" className="round" onClick={() => say(n.text, { rate: 0.9, pitch: 1 })} aria-label={t('सुनो', 'Listen')}><Icon name="sound" /></button>}</div><small>{n.by}, {timeText(n.at, lang)}{n.private && `. ${t(`सिर्फ़ ${child.name} के लिए`, `Only about ${child.name}`)}`}</small></li>
    ))}</ul>
  );
}
