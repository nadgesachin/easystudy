import { useEffect, useRef, useState } from 'react';

/* Small moving parts used on every screen. All motion is CSS, so cheap phones and old panels keep up,
   and it stops for people who switched animations off. */

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to a number once it appears. */
export function CountUp({ to, suffix = '' }) {
  const [now, setNow] = useState(still() ? to : 0);
  const from = useRef(0);
  useEffect(() => {
    if (still()) { setNow(to); return undefined; }
    const start = performance.now();
    const first = from.current;
    let frame;
    const step = (t) => {
      const p = Math.min(1, (t - start) / 700);
      const value = Math.round(first + (to - first) * (1 - (1 - p) ** 3));
      from.current = value;
      setNow(value);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A hidden tab draws no frames, so the right number is set in any case.
    const sure = setTimeout(() => { from.current = to; setNow(to); }, 1000);
    return () => { cancelAnimationFrame(frame); clearTimeout(sure); };
  }, [to]);
  return <>{now}{suffix}</>;
}

/** A ring that fills to a percentage. */
export function Ring({ value, label, size = 112, children }) {
  return (
    <div className="ring" style={{ '--size': `${size}px` }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" pathLength="100" /><circle className="fill" cx="50" cy="50" r="42" pathLength="100" style={{ '--to': 100 - Math.min(100, value ?? 0) }} /></svg>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const PAPER = ['#ffcf33', '#ff8a5c', '#5ad1a0', '#8fa2ff', '#ffffff', '#f77fb0'];
/** Paper bits, once. Decoration only. */
export function Confetti({ pieces = 44 }) {
  if (still()) return null;
  return (
    <div className="confetti" aria-hidden="true">{Array.from({ length: pieces }, (_, i) => (
      <i key={i} style={{ '--x': `${(i * 61.8) % 100}%`, '--drift': `${((i * 37) % 21) - 10}vw`, '--turn': `${360 + ((i * 97) % 540)}deg`, '--wait': `${(i % 11) * 60}ms`, '--time': `${1900 + ((i * 53) % 1100)}ms`, background: PAPER[i % PAPER.length] }} />
    ))}</div>
  );
}

const LEAVES = 60;
// Leaves sit on a sunflower spiral inside the crown, so any number of them looks like a tree.
const SPOTS = Array.from({ length: LEAVES }, (_, i) => {
  const r = Math.sqrt((i + 0.6) / LEAVES);
  const a = i * 2.39996;
  return { x: 150 + Math.cos(a) * r * 112, y: 112 + Math.sin(a) * r * 84, turn: (a * 57.3) % 360 };
});
const GREENS = ['#2fa866', '#46bd78', '#1f8f55', '#6ccf8c'];

/** One leaf for each finished piece of work. Nobody can see whose leaf is missing. */
export function Tree({ done, total, label }) {
  // Large classes share the same crown: the share of leaves stays true.
  const full = Math.min(LEAVES, Math.max(1, total));
  const shown = total > LEAVES ? Math.round((done / total) * LEAVES) : done;
  const order = SPOTS.slice(0, full);
  const complete = total > 0 && done >= total;
  return (
    <svg className={`tree${complete ? ' full' : ''}`} viewBox="26 12 248 276" role="img" aria-label={label}>
      <ellipse className="ground" cx="150" cy="276" rx="96" ry="11" />
      <path className="trunk" d="M138 276c6-40 4-70-2-98-10-10-26-16-38-34 18 10 30 14 38 18-2-22-6-40-14-58 14 14 22 32 26 50 6-20 14-36 28-50-8 20-14 38-14 60 10-6 22-10 36-24-8 20-24 30-34 40-6 30-6 58 0 96z" />
      <g>{order.map((s, i) => (
        <g key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.turn})`}>
          <path className={i < shown ? 'leaf on' : 'leaf'} style={{ '--i': i, fill: i < shown ? GREENS[i % 4] : undefined }} d="M0 16C-14 6-13-10 0-19 13-10 14 6 0 16z" />
        </g>
      ))}</g>
      {complete && <g className="fruits">{[4, 13, 24, 9, 31].filter((i) => i < full).map((i) => <circle key={i} cx={SPOTS[i].x} cy={SPOTS[i].y + 8} r="8" />)}</g>}
    </svg>
  );
}

const SUBJECTS = [
  [/math|ganit|गणित/i, 'violet', 'M5 7h6M8 4v6M14 7h5M5.5 15.5l5 5M10.5 15.5l-5 5M14 16h5M14 20h5'],
  [/hindi|हिं|marathi|gujarati|sanskrit/i, 'coral', 'M4 6h16M9 6v12M9 12h5a3 3 0 010 6M17 6v13'],
  [/english/i, 'teal', 'M4 19l5-14 5 14M6 14h6M17 11a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM20.5 11v8'],
  [/scien|evs|environ|bio/i, 'olive', 'M5 20C5 10 11 5 20 4c0 9-5 15-13 14M5 20c2-5 5-8 9-10'],
];
/** Colour and picture of a subject, so a parent who cannot read still knows which book to open. */
export function subjectLook(name) {
  const [, tone, path] = SUBJECTS.find(([match]) => match.test(name)) ?? [null, 'pink', 'M5 4h11l3 3v13H5zM9 10h6M9 14h6'];
  return { tone, path };
}
export function SubjectIcon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={subjectLook(name).path} /></svg>;
}

const DAY_LETTERS = { en: ['M', 'T', 'W', 'T', 'F', 'S'], hi: ['सो', 'मं', 'बु', 'गु', 'शु', 'श'] };
const MARK = { done: '★', not_done: '○', unsigned: '?', excused: '–', absent: '–' };
/** The last weeks as rows of days, Monday first. */
export function DayGrid({ from, today, days, lang = 'en', names }) {
  const byDay = new Map(days.map((d) => [d.dueOn, d.status]));
  const add = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weeks = [];
  // Weeks before the first homework would only be empty boxes.
  let start = from;
  while (days.length && add(start, 7) <= days[0].dueOn) start = add(start, 7);
  for (let monday = start; monday <= today; monday = add(monday, 7)) weeks.push(Array.from({ length: 6 }, (_, i) => add(monday, i)));
  const date = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div className="day-grid">
      <div className="week head" aria-hidden="true"><span />{DAY_LETTERS[lang].map((d, i) => <b key={i}>{d}</b>)}</div>
      {weeks.map((week, w) => (
        <div className="week" key={week[0]}><small>{date(week[0])}</small>{week.map((day, i) => {
          const status = byDay.get(day);
          return <span key={day} className={`cell ${status ?? 'free'}${day === today ? ' now' : ''}`} style={{ '--i': w * 6 + i }} title={`${date(day)}${status ? `: ${names[status]}` : ''}`}>{status && <><i aria-hidden="true">{MARK[status]}</i><span className="sr">{date(day)}: {names[status]}</span></>}</span>;
        })}</div>
      ))}
    </div>
  );
}

/** A child's numbers for the last weeks: used by the teacher and by the parent. */
export function ProgressView({ progress: p, name, t = (_hi, en) => en, lang = 'en' }) {
  const names = { done: t('किया', 'Done'), not_done: t('नहीं किया', 'Not done'), unsigned: t('साइन नहीं हुआ', 'Not signed'), excused: t('छूट', 'Excused'), absent: t('स्कूल नहीं आए', 'Absent') };
  const answered = p.total.self + p.total.helped;
  if (!p.days.length) return <p>{t('अभी कोई पुराना होमवर्क नहीं है। कुछ दिन बाद यहाँ प्रोग्रेस दिखेगी।', 'No finished homework days yet. Progress shows here after a few days.')}</p>;
  return (
    <div className="progress stack">
      <div className="progress-top">
        <Ring value={p.week.days ? (p.week.done / p.week.days) * 100 : 0} label={t(`इस हफ़्ते ${p.week.days} में से ${p.week.done} दिन पूरे`, `${p.week.done} of ${p.week.days} days finished this week`)}><b>{p.week.done}/{p.week.days}</b><small>{t('इस हफ़्ते', 'this week')}</small></Ring>
        <div className="badges">
          <p className="badge fire"><b><CountUp to={p.streak} /></b><span>{t('दिन लगातार', p.streak === 1 ? 'day in a row' : 'days in a row')}</span></p>
          <p className="badge star"><b><CountUp to={p.stars} /></b><span>{t('स्टार, 5 हफ़्ते में', 'stars in 5 weeks')}</span></p>
        </div>
      </div>
      <DayGrid from={p.from} today={p.today} days={p.days} lang={lang} names={names} />
      <p className="legend">{['done', 'not_done', 'unsigned', 'excused'].map((s) => <span key={s}><i className={`cell ${s}`} aria-hidden="true">{MARK[s]}</i>{names[s]}</span>)}</p>
      <h3>{t('हर विषय', 'Subject by subject')}</h3>
      <ul className="bars">{p.subjects.filter((s) => s.total > 0).map((s) => (
        <li key={s.subject} className={subjectLook(s.subject).tone}><SubjectIcon name={s.subject} /><b>{s.subject}</b><span className="bar"><i style={{ '--to': s.done / s.total }} /></span><span>{s.done}/{s.total}</span></li>
      ))}</ul>
      {answered > 0 && <p>{t(`${name} ने ${answered} में से ${p.total.self} काम खुद किए, ${p.total.helped} मदद से।`, `${name} did ${p.total.self} of ${answered} signed tasks alone and ${p.total.helped} with help.`)}</p>}
    </div>
  );
}
