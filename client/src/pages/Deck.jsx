import { useEffect, useMemo, useRef, useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import { api } from '../api.js';
import { canSpeak, hush, say } from '../bot/speech.js';
import { Confetti, SubjectIcon, subjectLook } from '../fx.jsx';
import { Icon } from '../icons.jsx';
import { dayName, errorText, timeText, useLang } from '../lang.jsx';
import { Kite } from '../sky.jsx';
import { PagePhotos } from '../pagePhotos.jsx';
import { ErrorNote, REASONS, useAction } from '../ui.jsx';

const ANSWERS = [
  ['self', 'खुद किया', 'Did it alone', 'star'],
  ['helped', 'मदद से किया', 'Did it with help', 'hands'],
  ['not_done', 'नहीं हुआ', 'Not done', 'cross'],
];
const nameOf = (answer) => ANSWERS.find(([value]) => value === answer);
const complete = (a) => Boolean(a?.answer) && (a.answer !== 'not_done' || Boolean(a.reason));
const same = (a, b) => ['answer', 'reason', 'stuck'].every((key) => (a?.[key]?.trim() || null) === (b?.[key]?.trim() || null));

/** One subject at a time, then one sign for the whole day. */
export function Deck({ child, day, reload }) {
  const { t, lang } = useLang();
  const { busy, error, run } = useAction();
  const signed = useMemo(() => Object.fromEntries(day.items.map((i) => [i.id, { answer: i.answer, reason: i.reason, stuck: i.stuck }])), [day]);
  const [answers, setAnswers] = useState(signed);
  const [at, setAt] = useState(() => { const first = day.items.findIndex((i) => !complete(signed[i.id])); return first < 0 ? day.items.length : first; });
  const [back, setBack] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [changed, setChanged] = useState(null); // the message, when the teacher corrected the homework meanwhile
  // The teacher may add a subject while this page is open: answers already given stay.
  useEffect(() => { setAnswers((now) => ({ ...signed, ...Object.fromEntries(Object.entries(now).filter(([k, v]) => k in signed && v.answer)) })); }, [signed]);
  useEffect(() => hush, []);

  const items = day.items;
  const step = Math.min(at, items.length);
  // On a small phone the last answer leaves the page scrolled down, and the next card or the sign button would be out of sight.
  const deck = useRef(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step && !fresh) return;
    shown.current = step;
    if (deck.current.getBoundingClientRect().top >= 0) return;
    deck.current.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step, fresh]);
  const go = (to) => { hush(); setBack(to < step); setAt(to); };
  const ready = items.every((i) => complete(answers[i.id]));
  const isSigned = items.every((i) => i.signedAt && same(answers[i.id], signed[i.id]));
  const after = (now) => { const open = items.findIndex((i, n) => n > step && !complete(now[i.id])); return open < 0 ? items.length : open; };
  const set = (id, value, move) => {
    const now = { ...answers, [id]: { ...answers[id], ...value } };
    setAnswers(now);
    setFresh(false);
    // A short pause lets the chosen button light up before the next card comes.
    if (move) setTimeout(() => go(after(now)), 380);
  };
  const sign = () => run(async () => {
    setChanged(null);
    try {
      const { challengeId, options } = await api.post('/parent/signoff/options', {
        studentId: child.id, dueOn: day.dueOn, answers: items.map((i) => ({ homeworkId: i.id, version: i.version, ...answers[i.id] })),
      });
      await api.post('/parent/signoff/verify', { challengeId, response: await startAuthentication({ optionsJSON: options }) });
    } catch (e) {
      if (e.code !== 'changed') throw e;
      // The teacher corrected the homework: start again at the first card, so nobody signs a text they have not seen.
      setAnswers({});
      setFresh(false);
      setChanged(e);
      go(0);
      await reload();
      return;
    }
    setFresh(true);
    await reload();
  });

  return (
    <section className="deck" ref={deck} aria-label={dayName(day.dueOn, lang)}>
      <div className={`kite-steps${fresh ? ' cheer' : ''}`}>
        {items.map((i, n) => {
          const a = answers[i.id];
          const state = !complete(a) ? 'waiting' : a.answer === 'not_done' ? 'low' : 'up';
          return <button type="button" key={i.id} className={state} style={{ '--i': n }} aria-current={n === step ? 'step' : undefined} onClick={() => go(n)}><Kite n={n} pale={state !== 'up'} /><span>{i.subject}</span></button>;
        })}
        <button type="button" className={`last${isSigned ? ' ok' : ''}`} disabled={!ready} aria-current={step === items.length ? 'step' : undefined} onClick={() => go(items.length)}><Icon name="check" /><span>{t('साइन', 'Sign')}</span></button>
      </div>
      <ErrorNote>{changed && errorText(changed, t)}</ErrorNote>
      {step < items.length
        ? <Card key={items[step].id} item={items[step]} answer={answers[items[step].id] ?? {}} back={back} set={(value, move) => set(items[step].id, value, move)} next={() => go(after(answers))} />
        : (
          <div key="sign" className={`deck-card sign-card ${back ? 'from-left' : 'from-right'}`}>
            <ul className="answers">{items.map((i, n) => {
              const a = answers[i.id];
              return (
                <li key={i.id}><button type="button" className={subjectLook(i.subject).tone} onClick={() => go(n)} aria-label={`${i.subject}: ${t('बदलें', 'change')}`}>
                  <span className="book"><SubjectIcon name={i.subject} /></span>
                  <span><b>{i.subject}</b><small>{a?.answer === 'not_done' ? `${t(...nameOf('not_done').slice(1, 3))}: ${t(...(REASONS[a.reason] ?? ['', '']))}${a.stuck ? ` (${a.stuck})` : ''}` : t(...(nameOf(a?.answer) ?? ['', '', '']).slice(1, 3))}</small></span>
                  <i className={a?.answer === 'not_done' ? 'later' : 'yes'} aria-hidden="true">{a?.answer === 'not_done' ? '…' : '✓'}</i>
                </button></li>
              );
            })}</ul>
            {isSigned ? (
              <div className={`seal${fresh ? ' fresh' : ''}`} role="status">
                {fresh && <Confetti />}
                <div className="stamp"><b>{t('साइन हो गया', 'Signed')}</b><span>{timeText(items[0].signedAt, lang)}</span></div>
                <p>{items.some((i) => i.reason === 'not_understood')
                  ? t('टीचर को पता चल गया कि कहाँ अटके, ताकि क्लास में फिर समझाया जा सके।', 'The teacher now knows where your child is stuck and can explain it again in class.')
                  : t('धन्यवाद! सुबह टीचर को सब तैयार मिलेगा।', 'Thank you! The teacher has it before the morning.')}</p>
              </div>
            ) : (
              <>
                <ErrorNote>{error && errorText(error, t)}</ErrorNote>
                <button type="button" className={`finger${busy ? ' busy' : ''}`} disabled={!ready || busy} onClick={sign}><Icon name="finger" /><b>{busy ? t('रुकिए…', 'Please wait…') : t('साइन करें', 'Sign now')}</b><small>{t('फेस या फिंगरप्रिंट से', 'with face or fingerprint')}</small></button>
              </>
            )}
            {child.photos && <PagePhotos child={child} items={items.filter((i) => i.photo || (complete(answers[i.id]) && (answers[i.id].answer !== 'not_done' || answers[i.id].reason === 'not_understood')))} reload={reload} />}
          </div>
        )}
      <p className="deck-foot">{t(`${timeText(day.closesAt, lang)} तक साइन करें`, `Open until ${timeText(day.closesAt, lang)}`)}</p>
    </section>
  );
}

function Card({ item, answer, set, next, back }) {
  const { t } = useLang();
  const readOut = () => say([item.subject, item.title, item.details, item.ask && `${t('बच्चे से पूछें', 'Ask your child')}. ${item.ask}`].filter(Boolean).join('. '), { rate: 0.9, pitch: 1 });
  return (
    <article className={`deck-card ${subjectLook(item.subject).tone} ${back ? 'from-left' : 'from-right'}`}>
      <header>
        <span className="book"><SubjectIcon name={item.subject} /></span>
        <div><h2>{item.subject}</h2>{item.minutes && <small><Icon name="clock" />{t(`करीब ${item.minutes} मिनट`, `about ${item.minutes} minutes`)}</small>}</div>
        {canSpeak && <button type="button" className="round" onClick={readOut} aria-label={t('सुनो', 'Listen')}><Icon name="sound" /></button>}
      </header>
      <p className="work">{item.title}</p>
      {item.details && <p className="details">{item.details}</p>}
      {item.file && <a className="btn outline" href={`/api/files/${item.file}`} target="_blank" rel="noreferrer">{t('फ़ोटो या PDF देखें', 'Open photo or PDF')}</a>}
      {item.ask && <p className="ask-child"><b>{t('बच्चे से पूछें', 'Ask your child')}</b>{item.ask}</p>}
      <p className="no-check">{t('सवाल सही हैं या गलत, यह टीचर देखेंगे। आप बस बताइए कि काम हुआ या नहीं।', 'The teacher checks the answers. You only say whether it was done.')}</p>
      <div className="answer-row" role="group" aria-label={t('होमवर्क हुआ?', 'Is it done?')}>
        {ANSWERS.map(([value, hi, en, icon]) => (
          <button type="button" key={value} className={value} aria-pressed={answer.answer === value} onClick={() => set({ answer: value, reason: value === 'not_done' ? answer.reason ?? null : null, stuck: value === 'not_done' ? answer.stuck : '' }, value !== 'not_done')}><Icon name={icon} />{t(hi, en)}</button>
        ))}
      </div>
      {answer.answer === 'not_done' && (
        <div className="why">
          <h3>{t('क्या हुआ?', 'What happened?')}</h3>
          <div className="choices reasons">
            {Object.entries(REASONS).map(([value, names]) => <button type="button" key={value} aria-pressed={answer.reason === value} onClick={() => set({ reason: value, stuck: value === 'not_understood' ? answer.stuck : '' }, value !== 'not_understood')}>{t(...names)}</button>)}
          </div>
          {answer.reason === 'not_understood' && (
            <div className="stuck-box">
              <label className="field"><span>{t('कौन सा सवाल? (चाहें तो)', 'Which question? (if you know)')}</span>
                <input value={answer.stuck ?? ''} maxLength={80} placeholder={t('जैसे: सवाल 3', 'For example: question 3')} onChange={(e) => set({ stuck: e.target.value }, false)} /></label>
              <button type="button" className="btn primary big" onClick={next}>{t('आगे', 'Next')}</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
