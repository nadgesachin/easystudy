import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Dialog, ErrorNote, Field, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';

export function SchoolList() {
  const { data, error, reload } = useLoad('/admin/schools');
  const [search, setSearch] = useState('');
  const sync = useAction();
  if (!data) return <Loading error={error} signIn="/staff" />;
  const words = search.trim().toLowerCase();
  const shown = data.filter((s) => `${s.name} ${s.code} ${s.block} ${s.district}`.toLowerCase().includes(words));
  return (
    <StaffPage
      title={`Schools (${data.length})`}
      actions={<button type="button" className="btn outline" disabled={sync.busy} onClick={() => sync.run(async () => { await api.post('/admin/schools/sync'); await reload(); })}>{sync.busy ? 'Updating…' : 'Update school list'}</button>}
    >
      <ErrorNote>{sync.error?.message}</ErrorNote>
      <Field label="Search by name, code or block"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      <div className="scroll">
        <table>
          <thead><tr><th>School</th><th>Code</th><th>Block</th><th className="num">Classes</th></tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.id}><td><Link to={`/schools/${s.id}`}>{s.name}</Link></td><td>{s.code}</td><td>{s.block}</td><td className="num">{s.classes}</td></tr>
          ))}</tbody>
        </table>
      </div>
      {!shown.length && <p>No school matches this search.</p>}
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
  if (!data) return <Loading error={error} signIn="/staff" />;
  const save = (what) => async (values) => { await api.post(`/admin/schools/${id}/${what}`, values); await reload(); };
  return (
    <StaffPage
      title={data.name} back="/schools"
      actions={<>
        <button type="button" className="btn outline" onClick={() => setAdding('teacher')}>Add teacher</button>
        <button type="button" className="btn primary" disabled={!data.teachers.length} onClick={() => setAdding('class')}>Add class</button>
      </>}
    >
      <p>{data.code}{data.block && `, ${data.block}`}</p>
      <h2>Classes</h2>
      {data.classes.length ? (
        <div className="scroll"><table>
          <thead><tr><th>Class</th><th>Teacher</th><th className="num">Students</th></tr></thead>
          <tbody>{data.classes.map((c) => (
            <tr key={c.id}><td><Link to={`/class/${c.id}`}>{c.name}</Link></td><td>{c.teacher?.name ?? 'No teacher'}</td><td className="num">{c.students}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p>{data.teachers.length ? 'No classes yet.' : 'Add a teacher first, then add their class.'}</p>}
      {data.teachers.length > 0 && <><h2>Teachers</h2><ul className="plain">{data.teachers.map((x) => <li key={x.id}>{x.name} <small>{x.email}</small></li>)}</ul></>}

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
