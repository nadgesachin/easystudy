import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { readClassList, TEMPLATE } from '../classList.js';
import { Icon } from '../icons.jsx';
import { timeText } from '../lang.jsx';
import { Dialog, ErrorNote, Field, Loading, RELATIONS, useAction, useLoad } from '../ui.jsx';
import { STEPS } from './ChildPage.jsx';

export function StudentsTab({ id }) {
  const { data, error, reload } = useLoad(`/classes/${id}/students`);
  const [adding, setAdding] = useState(null); // 'student' or a student row
  const [qr, setQr] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const action = useAction();
  // While a QR code is on the screen, notice when the parent has finished.
  useEffect(() => {
    if (!qr) return undefined;
    const timer = setInterval(reload, 4000);
    return () => clearInterval(timer);
  }, [qr, reload]);
  if (!data) return <Loading error={error} />;
  const waiting = data.filter((s) => !s.parents.some((p) => p.registered)).flatMap((s) => s.parents.map((parent) => ({ parent, student: s })));
  const next = qr && waiting.find((w) => w.student.rollNo > qr.student.rollNo);
  const qrDone = qr && data.some((s) => s.parents.some((p) => p.id === qr.parent.id && p.registered));
  const registered = data.filter((s) => s.parents.some((p) => p.registered)).length;
  const showQr = (parent, student) => action.run(async () => setQr({ parent, student, ...(await api.post(`/parents/${parent.id}/invite`)) }));
  const removePhone = () => action.run(async () => { await api.del(`/parents/${removing.id}/passkeys`); setRemoving(null); await reload(); });
  return (
    <>
    <Plans id={id} />
    <section className="card stack">
      <div className="row between"><h2>{registered} of {data.length} children have a registered parent</h2><div className="row"><button type="button" className="btn outline" onClick={() => setImporting(true)}>Add a class list</button>{waiting.length > 0 && <Link className="btn outline" to={`/slips/${id}`}>Print QR slips</Link>}<button type="button" className="btn primary" onClick={() => setAdding('student')}>Add student</button></div></div>
      {!data.length && <p>No students yet. Add the whole class at once from Excel, or one by one.</p>}
      <ErrorNote>{action.error?.message}</ErrorNote>
      <div className="scroll"><table className="people">
        <thead><tr><th className="num">Roll</th><th>Student</th><th>Parents</th></tr></thead>
        <tbody>{data.map((s) => (
          <tr key={s.id}>
            <td className="num">{s.rollNo}</td><td><Link to={`/class/${id}/child/${s.id}`}><b>{s.name}</b></Link> <button type="button" className="btn quiet" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>Edit</button></td>
            <td>
              {s.parents.map((p) => (
                <div className="parent-row" key={p.id}>
                  <span>{p.name} <small>{RELATIONS[p.relation]}</small></span>
                  {p.registered
                    ? <><span className="tag done">Registered</span><button type="button" className="btn quiet" onClick={() => setRemoving(p)}>Phone lost or changed</button></>
                    : <button type="button" className="btn outline small" disabled={action.busy} onClick={() => showQr(p, s)}>Show QR code</button>}
                </div>
              ))}
              <button type="button" className="btn quiet" onClick={() => setAdding(s)}>+ Add parent</button>
            </td>
          </tr>
        ))}</tbody>
      </table></div>

      {importing && <ImportList classId={id} onClose={() => setImporting(false)} onSaved={reload} />}
      {editing && <EditStudent classId={id} student={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {adding && <AddPerson classId={id} student={adding === 'student' ? null : adding} nextRoll={Math.max(0, ...data.map((s) => s.rollNo)) + 1} onClose={() => setAdding(null)} onSaved={reload} />}
      {qr && (
        <Dialog title={`QR code for ${qr.parent.name}`} onClose={() => { setQr(null); reload(); }}>
          {qrDone ? <p className="success" role="status">{qr.parent.name} is registered.</p> : <img className="qr" src={qr.qr} alt="QR code to register this parent" />}
          {next && <button type="button" className={`btn ${qrDone ? 'primary' : 'outline'}`} disabled={action.busy} onClick={() => showQr(next.parent, next.student)}>Next: {next.parent.name} ({next.student.name})</button>}
          {!qrDone && <><p>Ask the parent to scan this with their own phone, here in front of you. It works once, until {timeText(qr.expiresAt)}.</p>
          <p className="hint">Do not send it home with {qr.student.name}. Whoever scans it becomes the parent.</p>
          {qr.split && <p className="hint">This parent also has a child in another class. That class teacher shows them a second QR code, and both children come together on the phone.</p>}
          <a href={qr.url} target="_blank" rel="noreferrer">Open the link on this device (for testing)</a></>}
        </Dialog>
      )}
      {removing && (
        <Dialog title="Remove the old phone?" onClose={() => setRemoving(null)}>
          <p>{removing.name} will not be able to sign from the old phone. Past sign-offs stay. You can then show a new QR code.</p>
          <button type="button" className="btn danger" disabled={action.busy} onClick={removePhone}>Remove phone</button>
        </Dialog>
      )}
    </section>
    </>
  );
}

const DAY = 86400000;
/** Children with an open support plan, the longest without a new step first, and children who may need one. */
function Plans({ id }) {
  const { data } = useLoad(`/classes/${id}/support`);
  if (!data || !(data.open.length + data.suggested.length)) return null;
  const link = (student, text, tag) => <li key={student.id}><Link to={`/class/${id}/child/${student.id}`}><b>{student.name}</b><span>{text}</span>{tag}<Icon name="next" /></Link></li>;
  return (
    <section className="card stack">
      <h2>Children who need you</h2>
      <ul className="people-links">
        {data.open.map((c) => {
          const last = c.steps.at(-1);
          const days = Math.floor((Date.now() - new Date(last.at)) / DAY);
          return link(c.student, `${STEPS[last.kind]}, ${days ? `${days} ${days === 1 ? 'day' : 'days'} ago` : 'today'}`, days >= 7 && <span className="tag unsigned">Next step?</span>);
        })}
        {data.suggested.map((a) => link(a.student, `${a.missed} days not done this week`, <span className="tag">No plan yet</span>))}
      </ul>
      {data.closed.filter((c) => c.outcome === 'better').length > 0 && <p className="success">{data.closed.filter((c) => c.outcome === 'better').length} better in the last 30 days.</p>}
    </section>
  );
}

function ImportList({ classId, onClose, onSaved }) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(null);
  const { busy, error, run } = useAction();
  const { students, problems } = useMemo(() => readClassList(text), [text]);
  const pick = async (e) => { const file = e.target.files[0]; if (file) setText(await file.text()); };
  const save = () => run(async () => { setSaved(await api.post(`/classes/${classId}/students/import`, { students })); await onSaved(); });
  if (saved) {
    return (
      <Dialog title="Class list added" onClose={onClose}>
        <p role="status">Students added: {saved.students}. Parents added: {saved.parents}.</p>
        <p>Next, show each parent their QR code so they can register their own phone.</p>
      </Dialog>
    );
  }
  return (
    <Dialog wide title="Add a class list" onClose={onClose}>
      <p>Copy the cells from Excel or Google Sheets and paste them here. Columns: Roll, Student, Mother, Father, Guardian. Parent names can be empty.</p>
      <div className="row">
        <a className="btn outline" download="class-list.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}>Download a sample file</a>
        <label className="btn outline">Choose a CSV file<input className="hidden-file" type="file" accept=".csv,.tsv,.txt,text/csv" onChange={pick} /></label>
      </div>
      <Field label="Class list"><textarea rows="6" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Roll\tStudent\tMother\tFather'} /></Field>
      {problems.length > 0 && <div className="error" role="alert">{problems.slice(0, 6).map((p) => <p key={p}>{p}</p>)}{problems.length > 6 && <p>and {problems.length - 6} more</p>}</div>}
      {students.length > 0 && (
        <div className="scroll preview"><table>
          <thead><tr><th className="num">Roll</th><th>Student</th><th>Parents</th></tr></thead>
          <tbody>{students.map((s, i) => <tr key={i}><td className="num">{s.rollNo || '?'}</td><td>{s.name || '?'}</td><td>{s.parents.map((p) => `${p.name} (${RELATIONS[p.relation]})`).join(', ')}</td></tr>)}</tbody>
        </table></div>
      )}
      <ErrorNote>{error?.message}</ErrorNote>
      <button type="button" className="btn primary" disabled={busy || !students.length || problems.length > 0} onClick={save}>{students.length > 1 ? `Add ${students.length} students` : 'Add to class'}</button>
    </Dialog>
  );
}

function EditStudent({ classId, student, onClose, onSaved }) {
  const { busy, error, run } = useAction();
  const [sure, setSure] = useState(false);
  const [parents, setParents] = useState(student.parents);
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => { await api.put(`/students/${student.id}`, values); await onSaved(); onClose(); });
  };
  const removeParent = (p) => run(async () => {
    await api.del(`/students/${student.id}/parents/${p.id}`);
    setParents((now) => now.filter((x) => x.id !== p.id));
    await onSaved();
  });
  const removeStudent = () => run(async () => { await api.del(`/students/${student.id}`); await onSaved(); onClose(); });
  return (
    <Dialog title={sure ? `Remove ${student.name}?` : `Edit ${student.name}`} onClose={onClose}>
      {sure ? (
        <>
          <p>All homework records of this child are deleted for ever, and parents without another child here are removed too.</p>
          <ErrorNote>{error?.message}</ErrorNote>
          <div className="row"><button type="button" className="btn danger" disabled={busy} onClick={removeStudent}>Remove student</button><button type="button" className="btn outline" onClick={() => setSure(false)}>Keep</button></div>
        </>
      ) : (
        <>
          <form onSubmit={submit}>
            <Field label="Name"><input name="name" required maxLength="80" defaultValue={student.name} /></Field>
            <Field label="Roll number"><input name="rollNo" type="number" min="1" max="999" required defaultValue={student.rollNo} /></Field>
            <ErrorNote>{error?.code === 'duplicate' ? 'This roll number is already used' : error?.message}</ErrorNote>
            <button className="btn primary" disabled={busy}>Save</button>
          </form>
          <MoveStudent classId={classId} student={student} onDone={async () => { await onSaved(); onClose(); }} />
          {parents.length > 0 && <ul className="plain">{parents.map((p) => (
            <li key={p.id}><span>{p.name} <small>{RELATIONS[p.relation]}</small></span><button type="button" className="btn quiet" disabled={busy} onClick={() => removeParent(p)} aria-label={`Remove parent ${p.name}`}>Remove parent</button></li>
          ))}</ul>}
          <button type="button" className="btn quiet" onClick={() => setSure(true)}>This child has left the class</button>
        </>
      )}
    </Dialog>
  );
}

/** Shown to people who look after more than one class of the school, such as its admin teacher. */
function MoveStudent({ classId, student, onDone }) {
  const { data } = useLoad('/classes');
  const { busy, error, run } = useAction();
  const here = data?.find((c) => c.id === classId);
  const others = data?.filter((c) => c.manages && c.id !== classId && c.schoolId === here?.schoolId) ?? [];
  if (!others.length) return null;
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => { await api.put(`/students/${student.id}/class`, values); await onDone(); });
  };
  return (
    <details>
      <summary>Move to another class</summary>
      <form onSubmit={submit}>
        <p>The parents and their phones come along. Homework of the old class is no longer shown.</p>
        <Field label="New class"><select name="classId">{others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Roll number there"><input name="rollNo" type="number" min="1" max="999" required defaultValue={student.rollNo} /></Field>
        <ErrorNote>{error?.code === 'duplicate' ? 'This roll number is already used in that class' : error?.message}</ErrorNote>
        <button className="btn outline" disabled={busy}>Move</button>
      </form>
    </details>
  );
}

function AddPerson({ classId, student, nextRoll, onClose, onSaved }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const path = student ? `/students/${student.id}/parents` : `/classes/${classId}/students`;
    run(async () => { await api.post(path, values); await onSaved(); onClose(); });
  };
  return (
    <Dialog title={student ? `Add parent of ${student.name}` : 'Add student'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name"><input name="name" required maxLength="80" /></Field>
        {student
          ? <Field label="Relation"><select name="relation">{Object.entries(RELATIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          : <Field label="Roll number"><input name="rollNo" type="number" min="1" max="999" required defaultValue={nextRoll} /></Field>}
        <ErrorNote>{error?.code === 'duplicate' ? 'This roll number is already used' : error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>Save</button>
      </form>
    </Dialog>
  );
}
