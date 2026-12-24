import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { saveLogins } from '../loginSheet.js';
import { Dialog, ErrorNote, Field, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';

const LOGIN = { none: 'Not made', unused: 'Not used yet', used: 'In use' };

/** Makes the logins a few schools at a time, and saves what arrived even if a later step fails. */
function SchoolLogins({ schools, onClose, onChange }) {
  const [logins, setLogins] = useState([]);
  const [progress, setProgress] = useState('');
  const { busy, error, run } = useAction();
  const missing = schools.filter((s) => s.login === 'none');
  const unused = schools.filter((s) => s.login === 'unused');
  const make = (list, renew) => run(async () => {
    const made = [];
    try {
      for (let i = 0; i < list.length; i += 8) {
        setProgress(`${i} of ${list.length} schools`);
        made.push(...await api.post('/admin/school-logins', { schoolIds: list.slice(i, i + 8).map((s) => s.id), renew }));
      }
    } finally {
      setProgress('');
      setLogins(made);
      if (made.length) await saveLogins(made);
      await onChange();
    }
  });
  return (
    <Dialog title="School logins" onClose={onClose}>
      <p>Each school gets one admin teacher login. With it they add teachers and classes in their own school only, and choose their own password at the first sign-in.</p>
      <ErrorNote>{error?.message}</ErrorNote>
      {busy ? <p role="status">Making logins… {progress}. Keep this page open.</p> : logins.length > 0 ? (
        <>
          <p role="status">{logins.length} logins are in the Excel file <b>easyStudy-school-logins.xlsx</b>. The passwords are not kept here, so save the file before you close this.</p>
          <button type="button" className="btn primary" onClick={() => saveLogins(logins)}>Download again</button>
        </>
      ) : (
        <>
          {missing.length > 0 && <button type="button" className="btn primary" onClick={() => make(missing)}>Make {missing.length} logins and download Excel</button>}
          {unused.length > 0 && (
            <>
              <p>{unused.length} schools have not used their login yet. If you lost the file, give them new passwords. The old ones stop working.</p>
              <button type="button" className="btn outline" onClick={() => make(unused, 'unused')}>New passwords for {unused.length} schools</button>
            </>
          )}
          {!missing.length && !unused.length && <p>Every school is using its login. For a forgotten password, open that school.</p>}
        </>
      )}
    </Dialog>
  );
}

export function SchoolList() {
  const { data, error, reload } = useLoad('/admin/schools');
  const [search, setSearch] = useState('');
  const sync = useAction();
  const [logins, setLogins] = useState(false);
  if (!data) return <Loading error={error} signIn="/staff" />;
  const words = search.trim().toLowerCase();
  const shown = data.filter((s) => `${s.name} ${s.code} ${s.block} ${s.district}`.toLowerCase().includes(words));
  return (
    <StaffPage
      title={`Schools (${data.length})`}
      actions={<>
        <button type="button" className="btn outline" disabled={sync.busy} onClick={() => sync.run(async () => { await api.post('/admin/schools/sync'); await reload(); })}>{sync.busy ? 'Updating…' : 'Update school list'}</button>
        <button type="button" className="btn primary" onClick={() => setLogins(true)}>School logins</button>
      </>}
    >
      <ErrorNote>{sync.error?.message}</ErrorNote>
      <Field label="Search by name, code or block"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      <div className="scroll">
        <table>
          <thead><tr><th>School</th><th>Code</th><th>Block</th><th>Admin login</th><th className="num">Classes</th></tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.id}><td><Link to={`/schools/${s.id}`}>{s.name}</Link></td><td>{s.code}</td><td>{s.block}</td><td>{LOGIN[s.login]}</td><td className="num">{s.classes}</td></tr>
          ))}</tbody>
        </table>
      </div>
      {!shown.length && <p>No school matches this search.</p>}
      {logins && <SchoolLogins schools={data} onChange={reload} onClose={() => setLogins(false)} />}
    </StaffPage>
  );
}

function AddForm({ title, fields, onSave, onClose }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => { await onSave(values); onClose(); });
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {fields}
        <ErrorNote>{error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>Save</button>
      </form>
    </Dialog>
  );
}

export function SchoolPage() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(`/admin/schools/${id}`);
  const [adding, setAdding] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [login, setLogin] = useState(null);
  const change = useAction();
  if (!data) return <Loading error={error} signIn="/staff" />;
  const save = (what) => async (values) => { await api.post(`/admin/schools/${id}/${what}`, values); await reload(); };
  return (
    <StaffPage
      title={data.name} back={data.login && '/schools'}
      actions={<>
        <button type="button" className="btn outline" onClick={() => setAdding('teacher')}>Add teacher</button>
        <button type="button" className="btn primary" disabled={!data.teachers.length} onClick={() => setAdding('class')}>Add class</button>
      </>}
    >
      <p>{data.code}{data.block && `, ${data.block}`}</p>
      <ErrorNote>{change.error?.message}</ErrorNote>
      {data.login && (
        <p className="row">
          <span>Admin login: <b>{data.login.email ?? 'not made'}</b>{data.login.email && ` (${LOGIN[data.login.state].toLowerCase()})`}</span>
          <button type="button" className="btn quiet" onClick={() => setLogin([])}>{data.login.email ? 'Set new password' : 'Make login'}</button>
        </p>
      )}
      <h2>Classes</h2>
      {data.classes.length ? (
        <div className="scroll"><table>
          <thead><tr><th>Class</th><th>Teacher</th><th className="num">Students</th></tr></thead>
          <tbody>{data.classes.map((c) => (
            <tr key={c.id}><td><Link to={`/class/${c.id}`}>{c.name}</Link></td><td>
              <select aria-label={`Teacher of ${c.name}`} value={c.teacher?.id ?? ''} disabled={change.busy} onChange={(e) => change.run(async () => { await api.put(`/admin/classes/${c.id}/teacher`, { teacherId: e.target.value }); await reload(); })}>
                {!c.teacher && <option value="">No teacher</option>}
                {data.teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </td><td className="num">{c.students}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p>{data.teachers.length ? 'No classes yet.' : 'Add a teacher first, then add their class.'}</p>}
      {data.teachers.length > 0 && <><h2>Teachers</h2><ul className="plain">{data.teachers.map((x) => <li key={x.id}><span>{x.name} <small>{x.email}</small></span><button type="button" className="btn quiet" onClick={() => setResetting(x)}>Set new password</button></li>)}</ul></>}

      {login && (
        <Dialog title={`Admin login of ${data.name}`} onClose={() => setLogin(null)}>
          {login.length ? login.map((x) => (
            <div key={x.email} role="status">
              <p>Login ID: <b>{x.email}</b></p>
              <p>Password: <b>{x.password}</b></p>
              <p>It is shown only now. They choose their own password at the first sign-in.</p>
            </div>
          )) : (
            <>
              <p>{data.login.email ? 'The school’s admin teacher is signed out and the old password stops working.' : 'The admin teacher can add teachers and classes in this school only.'}</p>
              <ErrorNote>{change.error?.message}</ErrorNote>
              <button type="button" className="btn primary" disabled={change.busy} onClick={() => change.run(async () => { setLogin(await api.post('/admin/school-logins', { schoolIds: [id], renew: 'any' })); await reload(); })}>Make password</button>
            </>
          )}
        </Dialog>
      )}
      {resetting && (
        <AddForm title={`New password for ${resetting.name}`} onClose={() => setResetting(null)} onSave={(values) => api.put(`/admin/teachers/${resetting.id}/password`, values)} fields={
          <Field label="New password" hint="At least 8 characters. Give it to the teacher in person. They are signed out everywhere."><input name="password" required minLength="8" autoComplete="off" /></Field>
        } />
      )}
      {adding === 'teacher' && (
        <AddForm title="Add teacher" onClose={() => setAdding(null)} onSave={save('teachers')} fields={<>
          <Field label="Name"><input name="name" required maxLength="80" /></Field>
          <Field label="Email"><input name="email" type="email" required /></Field>
          <Field label="First password" hint="At least 8 characters. Give it to the teacher in person."><input name="password" required minLength="8" autoComplete="off" /></Field>
        </>} />
      )}
      {adding === 'class' && (
        <AddForm title="Add class" onClose={() => setAdding(null)} onSave={save('classes')} fields={<>
          <Field label="Class"><input name="grade" required maxLength="20" placeholder="5" /></Field>
          <Field label="Section"><input name="section" required maxLength="10" placeholder="A" /></Field>
          <Field label="Teacher"><select name="teacherId" required>{data.teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        </>} />
      )}
    </StaffPage>
  );
}
