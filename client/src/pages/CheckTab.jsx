import { useState } from 'react';
import { api } from '../api.js';
import { CountUp, Ring } from '../fx.jsx';
import { Icon } from '../icons.jsx';
import { dayName } from '../lang.jsx';
import { PhotoRound } from './PhotoRound.jsx';
import { Dialog, ErrorNote, Loading, MARKS, REASONS, StatusTag, useAction, useLoad } from '../ui.jsx';

const DAY_MARKS = [['verified', 'Checked', 'check'], ['not_done', 'Not done', 'cross'], ['absent', 'Absent', 'away'], ['excused', 'Excused', 'care']];

const SIGN = { done: '✓', not_done: '!', unsigned: '?', excused: '–' };
const SAY = { done: 'done', not_done: 'not done', unsigned: 'no sign', excused: 'absent or excused' };
/** The class at a glance. The small sign says the same as the colour. */
export function Faces({ students, onOpen }) {
  return (
    <ul className="faces">{students.map((s, i) => (
      <li key={s.id} className={s.status}><button type="button" style={{ '--i': i }} onClick={() => onOpen(s)}><i>{s.name[0]}<em aria-hidden="true">{SIGN[s.status]}</em></i>{s.name.split(' ')[0]}<span className="sr">, {SAY[s.status]}</span></button></li>
    ))}</ul>
  );
}

/** The morning round: one row per child, one tap for the whole day. Children who need a look come first. */
export function CheckTab({ id, onChange }) {
  const [day, setDay] = useState(null);
  const [one, setOne] = useState(null);
  const [touched, setTouched] = useState(new Set());
  const [told, setTold] = useState(0);
  const [round, setRound] = useState(null); // the photo the teacher is looking at
  const [diaries, setDiaries] = useState(null); // ids of the ticked children
  const { data, error, reload } = useLoad(`/classes/${id}/check${day ? `?day=${day}` : ''}`);
  const action = useAction();
  if (!data) return <Loading error={error} />;
  if (!data.day) return <p>No homework yet. Once you give some, you check it here.</p>;

  const mine = data.homework.filter((h) => h.canChange);
  const mineOf = (s) => s.items.filter((i) => mine.some((h) => h.id === i.homeworkId));
  const markOf = (s) => {
    const marks = new Set(mineOf(s).map((i) => i.mark));
    return marks.size === 1 ? [...marks][0] : null;
  };
  // A row stays in place after a tap, so the next child does not jump under the finger.
  const needsLook = (s) => s.status === 'unsigned' || s.status === 'not_done' || touched.has(s.id) || mineOf(s).some((i) => (i.mark && i.mark !== 'verified') || i.via === 'diary' || i.reason === 'ill');
  const shown = data.students.filter(needsLook);
  const save = (path, body) => action.run(async () => { await api.put(path, body); await reload(); onChange(); });
  const open = (s) => { setTouched((now) => new Set(now).add(s.id)); setOne(s.id); };
  const goTo = (to) => { setDay(to); setTold(0); setTouched(new Set()); };
  const markDay = (s, mark) => { setTouched((now) => new Set(now).add(s.id)); return save(`/classes/${id}/check/${s.id}`, { day: data.day, mark }); };
  const count = (status) => data.students.filter((s) => s.status === status).length;
  const signedOnly = data.students.flatMap(mineOf).filter((i) => ['self', 'helped'].includes(i.answer) && !i.mark).length;
  const allFine = () => action.run(async () => { const { marked } = await api.put(`/classes/${id}/check`, { day: data.day }); setTold(marked); await reload(); onChange(); });
  const noSign = data.students.filter((s) => mineOf(s).some((i) => i.status === 'unsigned'));
  const saveDiaries = () => action.run(async () => {
    await api.put(`/classes/${id}/diaries`, { day: data.day, studentIds: diaries });
    setTouched((now) => new Set([...now, ...diaries]));
    setDiaries(null);
    await reload();
    onChange();
  });
  const pages = data.students.flatMap((s) => s.items.filter((i) => i.photo).map((i) => ({ ...i, student: s, homework: data.homework.find((h) => h.id === i.homeworkId) })));
  const detail = one && data.students.find((s) => s.id === one);

  return (
    <section className="card stack">
      <div className="row between">
        <h2>{dayName(data.day)}</h2>
        <div className="row">
          <button type="button" className="btn outline small" disabled={!data.previousDay} onClick={() => goTo(data.previousDay)}>← Earlier</button>
          <button type="button" className="btn outline small" disabled={!data.nextDay} onClick={() => goTo(data.nextDay)}>Later →</button>
        </div>
      </div>
      <p>{data.homework.map((h) => `${h.subject}: ${h.title}`).join('. ')}</p>
      {data.open && <p className="hint">Parents can still sign for this day, so answers may change.</p>}
      <div className="check-top">
        <Ring value={data.students.length ? (count('done') / data.students.length) * 100 : 0} label={`${count('done')} of ${data.students.length} children done`}><b><CountUp to={count('done')} /></b><small>of {data.students.length} done</small></Ring>
        <p className="counts"><span className="tag not_done">{count('not_done')} not done</span><span className="tag unsigned">{count('unsigned')} without a sign</span><span className="tag">{count('excused')} absent or excused</span></p>
        {signedOnly > 0 && !data.open && <div className="all-fine"><button type="button" className="btn primary big" disabled={action.busy} onClick={allFine}><Icon name="check" />The signed ones are fine</button><small>Marks {signedOnly} signed answers as checked. Children in the list below stay as they are.</small></div>}
        {told > 0 && !signedOnly && <p className="success" role="status">{told} answers are marked as checked.</p>}
      </div>
      {pages.length > 0 && <button type="button" className="photo-bar" onClick={() => setRound(pages[0].photo)}><Icon name="camera" /><span><b>{pages.length === 1 ? '1 notebook photo' : `${pages.length} notebook photos`}</b><small>Look through them here, one tap each.</small></span><Icon name="next" /></button>}
      <ErrorNote>{action.error?.message}</ErrorNote>
      <Faces students={data.students} onOpen={open} />
      {shown.length > 0 && <div className="row between"><h3>To look at</h3>{noSign.length > 1 && <button type="button" className="btn outline" onClick={() => setDiaries([])}>Signed in diary: several at once</button>}</div>}
      {!shown.length && <p className="success">Every child’s homework is done and signed.</p>}
      <ul className="check-list">{shown.map((s) => (
        <li key={s.id}>
          <div className="who">
            <b>{s.rollNo}. {s.name}</b>
            <StatusTag status={s.status} />
            {!s.phone && <span className="tag">No phone: look in the diary</span>}
          </div>
          <div className="subjects">{s.items.map((i) => {
            const h = data.homework.find((x) => x.id === i.homeworkId);
            return <button type="button" key={h.id} className={`tag ${i.status}`} disabled={!h.canChange} onClick={() => open(s)}>{h.subject}{i.reason && !i.mark && `: ${i.reason === 'not_understood' ? `stuck${i.stuck ? `, ${i.stuck}` : ''}` : REASONS[i.reason][1].toLowerCase()}`}</button>;
          })}</div>
          {mine.length > 0 && <div className="marks">
            {DAY_MARKS.map(([value, name, icon]) => <button type="button" key={value} className={value} aria-pressed={markOf(s) === value} disabled={action.busy} onClick={() => markDay(s, markOf(s) === value ? null : value)}><Icon name={icon} />{name}</button>)}
            {(s.status === 'unsigned' || mineOf(s).some((i) => i.via === 'diary')) && (
              <button type="button" aria-pressed={mineOf(s).every((i) => i.via === 'diary')} disabled={action.busy} onClick={() => markDay(s, mineOf(s).every((i) => i.via === 'diary') ? null : 'diary')}>Signed in diary</button>
            )}
          </div>}
        </li>
      ))}</ul>
      {diaries && (
        <Dialog title="Whose diary is signed?" onClose={() => setDiaries(null)}>
          <p>Tick the children whose paper diary has a sign from home for {dayName(data.day)}. Answers and marks that are already there stay.</p>
          <button type="button" className="btn quiet" onClick={() => setDiaries(diaries.length === noSign.length ? [] : noSign.map((s) => s.id))}>{diaries.length === noSign.length ? 'Tick none' : 'Tick all'}</button>
          <div className="ticks">{noSign.map((s) => (
            <label key={s.id} className="check"><input type="checkbox" checked={diaries.includes(s.id)} onChange={(e) => setDiaries(e.target.checked ? [...diaries, s.id] : diaries.filter((x) => x !== s.id))} /><span>{s.rollNo}. {s.name}</span></label>
          ))}</div>
          <ErrorNote>{action.error?.message}</ErrorNote>
          <button type="button" className="btn primary" disabled={action.busy || !diaries.length} onClick={saveDiaries}>{diaries.length ? `Save ${diaries.length} ${diaries.length === 1 ? 'diary' : 'diaries'}` : 'Save'}</button>
        </Dialog>
      )}
      {round && <PhotoRound pages={pages} at={round} setAt={setRound} busy={action.busy} error={action.error} onClose={() => setRound(null)}
        onMark={(p, mark) => { setTouched((now) => new Set(now).add(p.student.id)); return save(`/homework/${p.homeworkId}/marks/${p.student.id}`, { mark }); }}
        onRemove={(p) => action.run(async () => { await api.del(`/photos/${p.photo}`); await reload(); })} />}
      {detail && (
        <Dialog title={detail.name} onClose={() => setOne(null)}>
          {detail.items.map((i) => {
            const h = data.homework.find((x) => x.id === i.homeworkId);
            return (
              <div key={h.id} className="one-subject">
                <p><b>{h.subject}</b> {h.title} {i.reason && <small>Parent says: {REASONS[i.reason][1]}</small>}</p>
                {i.photo && <button type="button" className="btn outline small" onClick={() => { setOne(null); setRound(i.photo); }}><Icon name="camera" />Notebook photo</button>}
                <div className="marks">{MARKS.map(([value, name]) => {
                  const on = value === 'diary' ? i.via === 'diary' : i.mark === value;
                  return <button type="button" key={value} aria-pressed={on} disabled={!h.canChange || action.busy} onClick={() => save(`/homework/${h.id}/marks/${detail.id}`, { mark: on ? null : value })}>{name}</button>;
                })}</div>
              </div>
            );
          })}
          {mine.length > 1 && <div className="one-subject"><p><b>The whole day</b></p><div className="marks">{DAY_MARKS.map(([value, name]) => <button type="button" key={value} aria-pressed={markOf(detail) === value} disabled={action.busy} onClick={() => markDay(detail, markOf(detail) === value ? null : value)}>{name}</button>)}</div></div>}
          <ErrorNote>{action.error?.message}</ErrorNote>
        </Dialog>
      )}
    </section>
  );
}
