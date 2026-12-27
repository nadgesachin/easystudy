import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { readClassList, TEMPLATE } from '../classList.js';
import { dayName, timeText } from '../lang.jsx';
import { Dialog, ErrorNote, Field, Goal, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';

const RELATIONS = { mother: 'Mother', father: 'Father', guardian: 'Guardian' };

export function ClassPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useLoad(`/classes/${id}`);
  const tab = params.get('tab') ?? 'homework';
  if (!data) return <Loading error={error} signIn="/staff" />;
  return (
    <StaffPage title={`Class ${data.name}`} actions={<Link className="btn accent" to={`/panel/${id}`}>Open class panel</Link>}>
      <p>{data.school}</p>
      <nav className="tabs">
        {[['homework', 'Homework'], ['students', 'Students and parents'], ['settings', 'Goal and activities']].map(([key, name]) => (
          <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setParams({ tab: key }, { replace: true })}>{name}</button>
        ))}
      </nav>
      {tab === 'homework' && <HomeworkTab room={data} />}
      {tab === 'students' && <StudentsTab id={id} />}
      {tab === 'settings' && <SettingsTab room={data} reload={reload} />}
    </StaffPage>
  );
}

function HomeworkTab({ room }) {
  const { data, error, reload } = useLoad(`/classes/${room.id}/homework`);
  const [adding, setAdding] = useState(false);
  if (!data) return <Loading error={error} />;
  const days = [...new Set(data.map((h) => h.dueOn))];
  return (
    <div className="split">
      <section>
        <div className="row between"><h2>Last two weeks</h2><button type="button" className="btn primary" onClick={() => setAdding(true)}>Give homework</button></div>
        {!days.length && <p>No homework yet. Give the first one and parents will see it at once.</p>}
        {days.map((day) => {
          const items = data.filter((h) => h.dueOn === day);
          return (
            <div key={day} className="day">
              <h3>Due {dayName(day)} {items[0].open && <span className="tag open">Parents can sign</span>}</h3>
              <ul className="ruled">
                {items.map((h) => (
                  <li key={h.id}>
                    <Link to={`/homework/${h.id}`}><b>{h.subject}</b><span>{h.title}</span></Link>
                    <span className="counts">
                      <span className="tag done">{h.counts.done} done</span>
                      {h.counts.not_done > 0 && <span className="tag not_done">{h.counts.not_done} not done</span>}
                      {h.counts.unsigned > 0 && <span className="tag unsigned">{h.counts.unsigned} not signed</span>}
                    </span>
                    {h.confused >= 3 && <p className="hint">{h.confused} children did not understand this. It may need another lesson.</p>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
      <aside>
        <Goal goal={room.goal} />
        <div className="box">
          <h2>Talk to these parents</h2>
          {room.alerts.length ? (
            <ul className="plain">{room.alerts.map((a) => <li key={a.student.id}><b>{a.student.name}</b><span>{a.missed} days missed this week</span></li>)}</ul>
          ) : <p>No child has missed 3 or more days in the last week.</p>}
          <small>Only you see this list. It never appears on the class panel.</small>
        </div>
      </aside>
      {adding && <GiveHomework room={room} onClose={() => setAdding(false)} onSaved={reload} />}
    </div>
  );
}

function GiveHomework({ room, onClose, onSaved }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (!form.get('file')?.size) form.delete('file');
    run(async () => { await api.post(`/classes/${room.id}/homework`, form); await onSaved(); onClose(); });
  };
  return (
    <Dialog title="Give homework" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Subject">
          <input name="subject" required maxLength="40" list="subjects" />
          <datalist id="subjects">{['गणित', 'हिंदी', 'English', 'पर्यावरण', 'ગુજરાતી'].map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Homework"><input name="title" required maxLength="140" placeholder="Page 42, questions 1 to 5" /></Field>
        <Field label="More details (optional)"><textarea name="details" rows="3" maxLength="2000" /></Field>
        <Field label="Photo or PDF (optional)" hint="JPG, PNG or PDF, up to 5 MB"><input name="file" type="file" accept="image/jpeg,image/png,application/pdf" /></Field>
        <Field label="Due on" hint={`Parents can sign until ${room.cutoff} AM on this day`}><input name="dueOn" type="date" required min={room.today} defaultValue={room.nextDue} /></Field>
        <ErrorNote>{error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Give homework'}</button>
      </form>
    </Dialog>
  );
}

function StudentsTab({ id }) {
  const { data, error, reload } = useLoad(`/classes/${id}/students`);
  const [adding, setAdding] = useState(null); // 'student' or a student row
  const [qr, setQr] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const action = useAction();
  if (!data) return <Loading error={error} />;
  const registered = data.filter((s) => s.parents.some((p) => p.registered)).length;
  const showQr = (parent, student) => action.run(async () => setQr({ parent, student, ...(await api.post(`/parents/${parent.id}/invite`)) }));
  const removePhone = () => action.run(async () => { await api.del(`/parents/${removing.id}/passkeys`); setRemoving(null); await reload(); });
  return (
    <section>
      <div className="row between"><h2>{registered} of {data.length} children have a registered parent</h2><div className="row"><button type="button" className="btn outline" onClick={() => setImporting(true)}>Add a class list</button><button type="button" className="btn primary" onClick={() => setAdding('student')}>Add student</button></div></div>
      {!data.length && <p>No students yet. Add the whole class at once from Excel, or one by one.</p>}
      <ErrorNote>{action.error?.message}</ErrorNote>
      <div className="scroll"><table>
        <thead><tr><th className="num">Roll</th><th>Student</th><th>Parents</th></tr></thead>
        <tbody>{data.map((s) => (
          <tr key={s.id}>
            <td className="num">{s.rollNo}</td><td><b>{s.name}</b> <button type="button" className="btn quiet" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>Edit</button></td>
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
      {editing && <EditStudent student={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {adding && <AddPerson classId={id} student={adding === 'student' ? null : adding} nextRoll={Math.max(0, ...data.map((s) => s.rollNo)) + 1} onClose={() => setAdding(null)} onSaved={reload} />}
      {qr && (
        <Dialog title={`QR code for ${qr.parent.name}`} onClose={() => { setQr(null); reload(); }}>
          <img className="qr" src={qr.qr} alt="QR code to register this parent" />
          <p>Ask the parent to scan this with their own phone, here in front of you. It works once, until {timeText(qr.expiresAt)}.</p>
          <p className="hint">Do not send it home with {qr.student.name}. Whoever scans it becomes the parent.</p>
          <a href={qr.url} target="_blank" rel="noreferrer">Open the link on this device (for testing)</a>
        </Dialog>
      )}
      {removing && (
        <Dialog title="Remove the old phone?" onClose={() => setRemoving(null)}>
          <p>{removing.name} will not be able to sign from the old phone. Past sign-offs stay. You can then show a new QR code.</p>
          <button type="button" className="btn danger" disabled={action.busy} onClick={removePhone}>Remove phone</button>
        </Dialog>
      )}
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

function EditStudent({ student, onClose, onSaved }) {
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
          {parents.length > 0 && <ul className="plain">{parents.map((p) => (
            <li key={p.id}><span>{p.name} <small>{RELATIONS[p.relation]}</small></span><button type="button" className="btn quiet" disabled={busy} onClick={() => removeParent(p)} aria-label={`Remove parent ${p.name}`}>Remove parent</button></li>
          ))}</ul>}
          <button type="button" className="btn quiet" onClick={() => setSure(true)}>This child has left the class</button>
        </>
      )}
    </Dialog>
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

function SettingsTab({ room, reload }) {
  const [activities, setActivities] = useState(room.activities.join('\n'));
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaved(false);
    run(async () => {
      await api.put(`/classes/${room.id}/settings`, {
        target: Number(form.get('target')), reward: form.get('reward'), activities: activities.split('\n').map((a) => a.trim()).filter(Boolean),
      });
      await reload();
      setSaved(true);
    });
  };
  return (
    <form className="narrow" onSubmit={submit} onChange={() => setSaved(false)}>
      <Field label="Weekly class goal (% of homework done)"><input name="target" type="number" min="1" max="100" required defaultValue={room.goal.target} /></Field>
      <Field label="Reward when the class reaches it"><input name="reward" required maxLength="120" defaultValue={room.goal.reward} /></Field>
      <Field label="Fun activities, one per line" hint="The panel and the bot only pick from this list. Keep them kind: something a child can enjoy doing.">
        <textarea rows="7" value={activities} onChange={(e) => setActivities(e.target.value)} />
      </Field>
      <ErrorNote>{error?.message}</ErrorNote>
      <div className="row"><button className="btn primary" disabled={busy}>Save</button>{saved && <span role="status">Saved</span>}</div>
    </form>
  );
}
