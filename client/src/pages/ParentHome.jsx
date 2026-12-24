import { useEffect, useMemo, useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import { api } from '../api.js';
import { dayName, errorText, LangButton, timeText, useLang } from '../lang.jsx';
import { canSpeak, hush, say } from '../bot/speech.js';
import { forgetPhone, Reminder } from '../Reminder.jsx';
import { ErrorNote, Loading, Notebook, REASONS, StatusTag, useAction, useLoad } from '../ui.jsx';

const ANSWERS = [
  ['self', 'खुद किया', 'Did it alone'],
  ['helped', 'मदद से किया', 'Did it with help'],
  ['not_done', 'नहीं किया', 'Not done'],
];

const readOut = (item) => say(`${item.subject}. ${item.title}. ${item.details}`, { rate: 0.9 });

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
      <header className="cover-top"><b>easyStudy</b><div className="row"><LangButton /><button type="button" className="btn ghost-light" onClick={signOut}>{t('बाहर निकलें', 'Sign out')}</button></div></header>
      {data.children.length > 1 && (
        <nav className="kids">{data.children.map((c) => <button type="button" key={c.id} aria-current={c.id === child.id ? 'true' : undefined} onClick={() => setChildId(c.id)}>{c.name}</button>)}</nav>
      )}
      {child && <Child key={child.id} child={child} reload={reload} />}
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
    <div className="cover">
      <header className="cover-top"><b>easyStudy</b><LangButton /></header>
      <main className="cover-main">
        <Notebook />
        <div className="label">
          <h1>{t('नमस्ते!', 'Hello!')}</h1>
          <p>{t('अपने फेस या फिंगरप्रिंट से खोलें।', 'Open with your face or fingerprint.')}</p>
          <ErrorNote>{error && errorText(error, t)}</ErrorNote>
          <button type="button" className="btn primary big" disabled={busy} onClick={signIn}>{t('खोलें', 'Open')}</button>
          <small>{t('पहली बार? बच्चे की टीचर से QR कोड लें।', 'First time? Get a QR code from your child’s teacher.')}</small>
        </div>
      </main>
    </div>
  );
}

function Child({ child, reload }) {
  const { t, lang } = useLang();
  return (
    <main>
      <div className="label name-label"><h1>{child.name}</h1><p>{t('कक्षा', 'Class')} {child.className}, {child.school}</p></div>
      {child.notices.length > 0 && (
        <section className="sheet">
          <h2>{t('टीचर के मैसेज', 'Messages from the teacher')}</h2>
          <Messages notices={child.notices.slice(0, 1)} child={child} />
          {child.notices.length > 1 && <details><summary>{t('पुराने मैसेज', 'Older messages')} ({child.notices.length - 1})</summary><Messages notices={child.notices.slice(1)} child={child} /></details>}
        </section>
      )}
      {!child.days.length && <section className="sheet"><h2>{t('आज कोई होमवर्क नहीं है', 'No homework today')}</h2><p>{t('टीचर के होमवर्क देते ही यहाँ दिखेगा।', 'It will show here as soon as the teacher gives it.')}</p></section>}
      {child.days.map((day) => <Day key={day.dueOn} childId={child.id} day={day} reload={reload} />)}
      <Reminder />
      {child.past.length > 0 && (
        <section className="sheet">
          <h2>{t('पिछले दिन', 'The last days')}</h2>
          <ul className="past">{child.past.map((d) => <li key={d.dueOn}><span>{dayName(d.dueOn, lang)}</span><StatusTag status={d.status} t={t} /></li>)}</ul>
        </section>
      )}
      {child.pending.length > 0 && (
        <section className="sheet">
          <h2>{t('पुराना बाकी काम', 'Older unfinished work')}</h2>
          <p>{t('पूरा करके टीचर को दिखाएँ, फिर ये यहाँ से हट जाएगा।', 'Finish it and show the teacher. It then leaves this list.')}</p>
          <ul className="ruled">{child.pending.map((p) => <li key={p.id}><b>{p.subject}</b> {p.title} <small>{dayName(p.dueOn, lang)}</small></li>)}</ul>
        </section>
      )}
    </main>
  );
}

function Messages({ notices, child }) {
  const { t, lang } = useLang();
  return (
    <ul className="notices">{notices.map((n) => (
      <li key={n.id}><p>{n.text}</p><small>{n.by}, {timeText(n.at, lang)}{n.private && `. ${t(`सिर्फ़ ${child.name} के लिए`, `Only about ${child.name}`)}`}</small></li>
    ))}</ul>
  );
}

function Day({ childId, day, reload }) {
  const { t, lang } = useLang();
  const { busy, error, run } = useAction();
  const signed = useMemo(() => Object.fromEntries(day.items.map((i) => [i.id, { answer: i.answer, reason: i.reason }])), [day]);
  const [answers, setAnswers] = useState(signed);
  useEffect(() => { setAnswers((now) => ({ ...signed, ...Object.fromEntries(Object.entries(now).filter(([k, v]) => k in signed && v.answer)) })); }, [signed]);
  useEffect(() => hush, []);

  const set = (id, value) => setAnswers((now) => ({ ...now, [id]: { ...now[id], ...value } }));
  const complete = day.items.every((i) => answers[i.id]?.answer && (answers[i.id].answer !== 'not_done' || answers[i.id].reason));
  const same = day.items.every((i) => signed[i.id].answer === answers[i.id]?.answer && (signed[i.id].reason ?? null) === (answers[i.id]?.reason ?? null));
  const signedAt = same && day.items.every((i) => i.signedAt) ? day.items[0].signedAt : null;

  const sign = () => run(async () => {
    const { challengeId, options } = await api.post('/parent/signoff/options', {
      studentId: childId, dueOn: day.dueOn, answers: day.items.map((i) => ({ homeworkId: i.id, ...answers[i.id] })),
    });
    await api.post('/parent/signoff/verify', { challengeId, response: await startAuthentication({ optionsJSON: options }) });
    await reload();
  });

  return (
    <section className="sheet">
      <h2>{dayName(day.dueOn, lang)} {t('के लिए होमवर्क', 'homework')}</h2>
      <p>{t(`${timeText(day.closesAt, lang)} तक साइन करें`, `Sign before ${timeText(day.closesAt, lang)}`)}</p>
      {day.items.map((item) => {
        const a = answers[item.id] ?? {};
        return (
          <article key={item.id}>
            <div className="row between">
              <h3>{item.subject}</h3>
              {canSpeak && <button type="button" className="btn quiet" onClick={() => readOut(item)}>{t('सुनो', 'Listen')}</button>}
            </div>
            <p className="work">{item.title}</p>
            {item.details && <p className="details">{item.details}</p>}
            {item.file && <a href={`/api/files/${item.file}`} target="_blank" rel="noreferrer">{t('फ़ोटो या PDF देखें', 'Open photo or PDF')}</a>}
            <div className="choices" role="group" aria-label={item.subject}>
              {ANSWERS.map(([value, hi, en]) => (
                <button type="button" key={value} className={value} aria-pressed={a.answer === value} onClick={() => set(item.id, { answer: value, reason: value === 'not_done' ? a.reason : null })}>{t(hi, en)}</button>
              ))}
            </div>
            {a.answer === 'not_done' && (
              <div className="choices reasons" role="group" aria-label={t('कारण', 'Reason')}>
                {Object.entries(REASONS).map(([value, names]) => <button type="button" key={value} aria-pressed={a.reason === value} onClick={() => set(item.id, { reason: value })}>{t(...names)}</button>)}
              </div>
            )}
          </article>
        );
      })}
      <footer className="sign">
        {signedAt ? (
          <div className="stamp" role="status"><b>{t('साइन हो गया', 'Signed')}</b><span>{timeText(signedAt, lang)}</span></div>
        ) : (
          <>
            <ErrorNote>{error && errorText(error, t)}</ErrorNote>
            <button type="button" className="btn primary big" disabled={!complete || busy} onClick={sign}>{busy ? t('रुकिए…', 'Please wait…') : t('फेस / फिंगरप्रिंट से साइन करें', 'Sign with face or fingerprint')}</button>
            {!complete && <small>{t('पहले हर विषय का जवाब चुनें', 'First choose an answer for every subject')}</small>}
          </>
        )}
      </footer>
    </section>
  );
}
