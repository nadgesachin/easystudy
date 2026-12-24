import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { dayName } from '../lang.jsx';
import { shrinkPhoto } from '../photo.js';
import { Dialog, ErrorNote, Field, useAction } from '../ui.jsx';

const SUBJECTS = ['Maths', 'Hindi', 'English', 'EVS', 'Gujarati', 'Marathi', 'Science', 'Social Science'];
let rowKey = 0;
const blank = (subject = '') => ({ key: rowKey += 1, subject, title: '', details: '', more: false, file: null });

/** What was typed but not sent. It survives a lost connection or a closed page. */
const draftKey = (id) => `homework-draft-${id}`;
function readDraft(id) {
  try {
    const rows = JSON.parse(localStorage.getItem(draftKey(id)));
    return Array.isArray(rows) && rows.length ? rows.map((r) => ({ ...blank(String(r.subject ?? '')), title: String(r.title ?? ''), details: String(r.details ?? ''), more: Boolean(r.details) })) : null;
  } catch { return null; }
}
function saveDraft(id, rows) {
  try {
    const typed = rows.filter((r) => r.title || r.details).map(({ subject, title, details }) => ({ subject, title, details }));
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
  const [sent, setSent] = useState(0);
  const { busy, error, run } = useAction();
  useEffect(() => { saveDraft(room.id, rows); }, [room.id, rows]);
  const set = (key, value) => setRows((now) => now.map((r) => (r.key === key ? { ...r, ...value } : r)));
  const ready = rows.filter((r) => r.title.trim());

  const holiday = room.holidays.find((h) => h.day === dueOn)?.name ?? (dueOn && new Date(`${dueOn}T00:00:00Z`).getUTCDay() === 0 ? 'a Sunday' : null);
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      let done = 0;
      try {
        for (const row of ready) {
          const form = new FormData();
          for (const [name, value] of Object.entries({ subject: row.subject, title: row.title, details: row.details, dueOn })) form.append(name, value);
          if (row.file) form.append('file', await shrinkPhoto(row.file));
          await api.post(`/classes/${room.id}/homework`, form);
          done += 1;
          // A sent subject leaves the form, so trying again never sends it twice.
          setRows((now) => now.filter((r) => r.key !== row.key));
        }
      } finally {
        setSent((n) => n + done);
        if (done) await onSaved();
      }
      saveDraft(room.id, []);
      onClose();
    });
  };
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
            {row.more && (
              <div className="more">
                <Field label="More details (optional)"><textarea rows="2" maxLength="2000" value={row.details} onChange={(e) => set(row.key, { details: e.target.value })} /></Field>
                <Field label="Photo or PDF (optional)" hint="Large photos are made smaller by themselves. PDF up to 5 MB."><input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => set(row.key, { file: e.target.files[0] ?? null })} /></Field>
              </div>
            )}
          </fieldset>
        ))}
        <datalist id="subjects">{SUBJECTS.map((s) => <option key={s} value={s} />)}</datalist>
        <button type="button" className="btn quiet" onClick={() => setRows([...rows, blank()])}>+ Another subject</button>
        <ErrorNote>{error && `${error.message}${sent ? `. ${sent} already given, the rest is still here.` : ''}`}</ErrorNote>
        <button className="btn primary" disabled={busy || !ready.length}>{busy ? 'Sending…' : ready.length > 1 ? `Give homework in ${ready.length} subjects` : 'Give homework'}</button>
      </form>
    </Dialog>
  );
}
