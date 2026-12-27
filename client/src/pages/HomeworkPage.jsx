import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { dayName, timeText } from '../lang.jsx';
import { Dialog, ErrorNote, Field, Loading, MARKS, REASONS, StaffPage, StatusTag, useAction, useLoad } from '../ui.jsx';

const ANSWER = { self: 'Did it alone', helped: 'Did it with help' };

function parentSays(s) {
  if (!s.answer) return 'No answer yet';
  if (s.via === 'diary') return 'Signed in the paper diary';
  const said = s.answer === 'not_done' ? `Not done: ${REASONS[s.reason]?.[1] ?? 'no reason'}${s.stuck ? ` (${s.stuck})` : ''}` : ANSWER[s.answer];
  return `${said}${s.signedAt ? `, ${timeText(s.signedAt)}` : ''}`;
}

export function HomeworkPage() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(`/homework/${id}`);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const action = useAction();
  const navigate = useNavigate();
  if (!data) return <Loading error={error} signIn="/staff" />;
  const mark = (student, value) => action.run(async () => {
    await api.put(`/homework/${id}/marks/${student.id}`, { mark: value });
    await reload();
  });
  const remove = () => action.run(async () => { await api.del(`/homework/${id}${signs ? '?again=1' : ''}`); navigate(`/class/${data.classId}`, { replace: true }); });
  const signs = data.students.filter((s) => s.answer).length;
  // Checked work is final. Signed work can still be corrected while parents can sign, and they are asked again.
  const changeable = data.canChange && data.students.every((s) => !s.mark) && (data.open || !signs);
  return (
    <StaffPage title={`${data.subject}: ${data.title}`} back={`/class/${data.classId}`} actions={changeable && <>{data.open && <button type="button" className="btn outline" onClick={() => setEditing(true)}>Change</button>}<button type="button" className="btn outline" onClick={() => setDeleting(true)}>Delete</button></>}>
      <p>Due {dayName(data.dueOn)}. {data.open ? 'Parents can still sign.' : 'Sign-off has closed.'} {data.file && <a href={`/api/files/${data.file}`} target="_blank" rel="noreferrer">Open the attached file</a>}</p>
      {data.ask && <p>Parents can ask: {data.ask}</p>}
      {data.details && <p className="details">{data.details}</p>}
      <p className="hint">{data.canChange ? 'Your check is final. If you mark a child here, it replaces the parent’s answer everywhere.' : 'Another teacher gave this homework, so only they and the class teacher can check it.'}</p>
      <ErrorNote>{action.error?.message}</ErrorNote>
      <div className="card scroll"><table className="roster">
        <thead><tr><th className="num">Roll</th><th>Student</th><th>Status</th><th>Parent says</th><th>Your check</th></tr></thead>
        <tbody>{data.students.map((s) => (
          <tr key={s.id}>
            <td className="num">{s.rollNo}</td><td><b>{s.name}</b></td><td><StatusTag status={s.status} /></td><td>{parentSays(s)}</td>
            <td><div className="marks">{MARKS.map(([value, name]) => {
              const on = value === 'diary' ? s.via === 'diary' : s.mark === value;
              return <button type="button" key={value} aria-pressed={on} disabled={!data.canChange || action.busy} onClick={() => mark(s, on ? null : value)}>{name}</button>;
            })}</div></td>
          </tr>
        ))}</tbody>
      </table></div>
      {editing && <EditHomework data={data} signs={signs} onClose={() => setEditing(false)} onSaved={reload} />}
      {deleting && <Dialog title="Delete this homework?" onClose={() => setDeleting(false)}>
        <p>Parents will no longer see it. This cannot be undone.</p>
        {signs > 0 && <p className="hint">{signs} already signed it. Their signs go too, and their phones get a short message.</p>}
        <ErrorNote>{action.error?.message}</ErrorNote>
        <button type="button" className="btn danger" disabled={action.busy} onClick={remove}>Delete homework</button>
      </Dialog>}
    </StaffPage>
  );
}

function EditHomework({ data, signs, onClose, onSaved }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => { await api.put(`/homework/${data.id}`, { ...values, again: signs > 0 }); await onSaved(); onClose(); });
  };
  return (
    <Dialog title="Change homework" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Subject"><input name="subject" required maxLength="40" defaultValue={data.subject} /></Field>
        <Field label="Homework"><input name="title" required maxLength="140" defaultValue={data.title} /></Field>
        <Field label="More details (optional)"><textarea name="details" rows="3" maxLength="2000" defaultValue={data.details} /></Field>
        <Field label="Minutes (optional)"><input name="minutes" type="number" min="1" max="240" defaultValue={data.minutes ?? ''} /></Field>
        <Field label="What can the parent ask the child? (optional)"><input name="ask" maxLength="160" defaultValue={data.ask} /></Field>
        <Field label="Due on"><input name="dueOn" type="date" required defaultValue={data.dueOn} /></Field>
        {signs > 0 && <p className="hint">{signs} already signed the old text. Those signs go, and the parents get a short message to look and sign again.</p>}
        <ErrorNote>{error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>{signs > 0 ? 'Save and ask to sign again' : 'Save'}</button>
      </form>
    </Dialog>
  );
}
