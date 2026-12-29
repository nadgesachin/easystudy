import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { dayName } from '../lang.jsx';
import { shrinkPhoto } from '../photo.js';
import { ShareDay } from '../share.jsx';
import { Dialog, ErrorNote, Field, useAction } from '../ui.jsx';

const SUBJECTS = ['Maths', 'Hindi', 'English', 'EVS', 'Gujarati', 'Marathi', 'Science', 'Social Science'];
const TIMES = ['10', '20', '30'];
let rowKey = 0;
const blank = (subject = '') => ({ key: rowKey += 1, subject, title: '', details: '', minutes: '', ask: '', more: false, file: null });

const addWeek = (day) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); };

/** What was typed but not sent. It survives a lost connection or a closed page. */
const draftKey = (id) => `homework-draft-${id}`;
function readDraft(id) {
  try {
    const rows = JSON.parse(localStorage.getItem(draftKey(id)));
    return Array.isArray(rows) && rows.length ? rows.map((r) => ({ ...blank(String(r.subject ?? '')), title: String(r.title ?? ''), details: String(r.details ?? ''), minutes: String(r.minutes ?? ''), ask: String(r.ask ?? ''), more: Boolean(r.details || r.ask) })) : null;
  } catch { return null; }
}
function saveDraft(id, rows) {
  try {
    const typed = rows.filter((r) => r.title || r.details).map(({ subject, title, details, minutes, ask }) => ({ subject, title, details, minutes, ask }));
    if (typed.length) localStorage.setItem(draftKey(id), JSON.stringify(typed));
    else localStorage.removeItem(draftKey(id));
  } catch { /* private window: no draft */ }
}

/** All subjects of the day in one form, sent together. */
export function GiveHomework({ room, subjects, onClose, onSaved }) {
  const [rows, setRows] = useState(() => {
    const draft = readDraft(room.id);
    if (draft) return [...draft, ...subjects.filter((s) => !draft.some((d) => d.subject === s)).slice(0, 8).map((s) => blank(s))];
    return subjects.length ? subjects.slice(0, 8).map((s) => blank(s)) : [blank()];
  });
  const [dueOn, setDueOn] = useState(room.nextDue);
  const [sent, setSent] = useState([]);
  const [finished, setFinished] = useState(false);
  const { busy, error, run } = useAction();
  useEffect(() => { saveDraft(room.id, rows); }, [room.id, rows]);
  const set = (key, value) => setRows((now) => now.map((r) => (r.key === key ? { ...r, ...value } : r)));
  const ready = rows.filter((r) => r.title.trim());

  const planned = ready.reduce((n, r) => n + (Number(r.minutes) || 0), 0);
  const week = planned + room.load.minutes;
  // The guide counts one week, so homework for another week is not added to this one.
  const over = room.load.limit !== null && dueOn >= room.load.from && dueOn < addWeek(room.load.from) && week > room.load.limit;
  const holiday = room.holidays.find((h) => h.day === dueOn)?.name ?? (dueOn && new Date(`${dueOn}T00:00:00Z`).getUTCDay() === 0 ? 'a Sunday' : null);
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const done = [];
      try {
        for (const row of ready) {
          const form = new FormData();
          for (const [name, value] of Object.entries({ subject: row.subject, title: row.title, details: row.details, minutes: row.minutes, ask: row.ask, dueOn })) form.append(name, value);
          if (row.file) form.append('file', await shrinkPhoto(row.file));
          await api.post(`/classes/${room.id}/homework`, form);
          done.push({ subject: row.subject, title: row.title });
          // A sent subject leaves the form, so trying again never sends it twice.
          setRows((now) => now.filter((r) => r.key !== row.key));
        }
      } finally {
        setSent((now) => [...now, ...done]);
        if (done.length) await onSaved();
      }
      saveDraft(room.id, []);
      setFinished(true);
    });
  };
  if (finished) {
    return (
      <Dialog title="Homework is given" onClose={onClose}>
        <p className="success" role="status">{sent.length === 1 ? '1 subject' : `${sent.length} subjects`} for {dayName(dueOn)}. Parents see it now.</p>
        <p>Does the class have a WhatsApp group? Send it there too, so that no family misses it. It names no child.</p>
        <div className="row"><ShareDay day={dueOn} className={room.name} items={sent} big /><button type="button" className="btn outline" onClick={onClose}>Done</button></div>
      </Dialog>
    );
  }
  return (
    <Dialog wide title="Give homework" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Due on" hint={`Parents can sign until ${room.cutoff} AM on this day`}><input type="date" required min={room.today} value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></Field>
        {holiday && <p className="hint">{dayName(dueOn)} is {holiday}. Choose another day if the school is closed.</p>}
        <p>Fill in the subjects that have homework. Empty ones are left out.</p>
        {rows.map((row, i) => (
          <fieldset className="work-row" key={row.key}>
            <input aria-label={`Subject ${i + 1}`} placeholder="Subject" list="subjects" maxLength="40" required={Boolean(row.title.trim())} value={row.subject} onChange={(e) => set(row.key, { subject: e.target.value })} />
            <input aria-label={`Homework ${i + 1}`} placeholder="Page 42, questions 1 to 5" maxLength="140" value={row.title} onChange={(e) => set(row.key, { title: e.target.value })} />
            <button type="button" className="btn quiet" aria-expanded={row.more} onClick={() => set(row.key, { more: !row.more })}>{row.more ? 'Less' : 'Photo, details'}</button>
            <div className="times" role="group" aria-label={`Time for homework ${i + 1}`}>{TIMES.map((m) => <button type="button" key={m} aria-pressed={row.minutes === m} onClick={() => set(row.key, { minutes: row.minutes === m ? '' : m })}>{m} min</button>)}</div>
            {row.more && (
              <div className="more">
                <Field label="More details (optional)"><textarea rows="2" maxLength="2000" value={row.details} onChange={(e) => set(row.key, { details: e.target.value })} /></Field>
                <Field label="What can the parent ask the child? (optional)" hint="One easy question, also for a parent who cannot read the book."><input maxLength="160" placeholder="Ask your child to say one table aloud" value={row.ask} onChange={(e) => set(row.key, { ask: e.target.value })} /></Field>
                <Field label="Photo or PDF (optional)" hint="Large photos are made smaller by themselves. PDF up to 5 MB."><input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => set(row.key, { file: e.target.files[0] ?? null })} /></Field>
              </div>
            )}
          </fieldset>
        ))}
        <datalist id="subjects">{SUBJECTS.map((s) => <option key={s} value={s} />)}</datalist>
        <button type="button" className="btn quiet" onClick={() => setRows([...rows, blank()])}>+ Another subject</button>
        {planned > 0 && <p className={over ? 'hint' : ''}>{room.load.limit === 0 ? `About ${planned} minutes. The School Bag Policy 2020 asks for no written homework in classes 1 and 2, so better something to talk about, draw or play.` : over ? `With this the class has about ${week} minutes this week. The guide for this class is ${room.load.limit}.` : `About ${planned} minutes in all.`}</p>}
        <ErrorNote>{error && `${error.message}${sent.length ? `. ${sent.length} already given, the rest is still here.` : ''}`}</ErrorNote>
        <button className="btn primary" disabled={busy || !ready.length}>{busy ? 'Sending…' : ready.length > 1 ? `Give homework in ${ready.length} subjects` : 'Give homework'}</button>
      </form>
    </Dialog>
  );
}
