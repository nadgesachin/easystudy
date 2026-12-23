import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { dayName, timeText } from '../lang.jsx';
import { Dialog, ErrorNote, Loading, REASONS, StaffPage, StatusTag, useAction, useLoad } from '../ui.jsx';

const ANSWER = { self: 'Did it alone', helped: 'Did it with help' };
const MARKS = [['verified', 'Copy checked'], ['not_done', 'Not done'], ['excused', 'Excuse'], ['diary', 'Signed in diary']];

function parentSays(s) {
  if (!s.answer) return 'No answer yet';
  if (s.via === 'diary') return 'Signed in the paper diary';
  const said = s.answer === 'not_done' ? `Not done: ${REASONS[s.reason]?.[1] ?? 'no reason'}` : ANSWER[s.answer];
  return `${said}${s.signedAt ? `, ${timeText(s.signedAt)}` : ''}`;
}

export function HomeworkPage() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(`/homework/${id}`);
  const [deleting, setDeleting] = useState(false);
  const action = useAction();
  const navigate = useNavigate();
  if (!data) return <Loading error={error} signIn="/staff" />;
  const mark = (student, value) => action.run(async () => {
    await api.put(`/homework/${id}/marks/${student.id}`, { mark: value });
    await reload();
  });
  const remove = () => action.run(async () => { await api.del(`/homework/${id}`); navigate(-1); });
  const canDelete = data.students.every((s) => !s.answer && !s.mark);
  return (
    <StaffPage title={`${data.subject}: ${data.title}`} actions={canDelete && <button type="button" className="btn outline" onClick={() => setDeleting(true)}>Delete</button>}>
      <p>Due {dayName(data.dueOn)}. {data.open ? 'Parents can still sign.' : 'Sign-off has closed.'} {data.file && <a href={`/api/files/${data.file}`} target="_blank" rel="noreferrer">Open the attached file</a>}</p>
      {data.details && <p className="details">{data.details}</p>}
      <p className="hint">Your check is final. If you mark a child here, it replaces the parent’s answer everywhere.</p>
      <ErrorNote>{action.error?.message}</ErrorNote>
      <div className="scroll"><table className="roster">
        <thead><tr><th className="num">Roll</th><th>Student</th><th>Status</th><th>Parent says</th><th>Your check</th></tr></thead>
        <tbody>{data.students.map((s) => (
          <tr key={s.id}>
            <td className="num">{s.rollNo}</td><td><b>{s.name}</b></td><td><StatusTag status={s.status} /></td><td>{parentSays(s)}</td>
            <td><div className="marks">{MARKS.map(([value, name]) => {
              const on = value === 'diary' ? s.via === 'diary' : s.mark === value;
              return <button type="button" key={value} aria-pressed={on} disabled={action.busy || (value === 'diary' && on)} onClick={() => mark(s, on ? null : value)}>{name}</button>;
            })}</div></td>
          </tr>
        ))}</tbody>
      </table></div>
      {deleting && <Dialog title="Delete this homework?" onClose={() => setDeleting(false)}>
        <p>Parents will no longer see it. This cannot be undone.</p>
        <button type="button" className="btn danger" disabled={action.busy} onClick={remove}>Delete homework</button>
      </Dialog>}
    </StaffPage>
  );
}
