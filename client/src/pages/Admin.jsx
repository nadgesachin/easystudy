import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Dialog, ErrorNote, Field, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';

function SummaryMetrics({ data }) {
  const totalStudents = data.classes?.reduce((acc, c) => acc + (c.students || 0), 0) ?? 0;
  const stats = [
    { label: 'Teachers', value: data.teachers?.length ?? 0 },
    { label: 'Classes', value: data.classes?.length ?? 0 },
    { label: 'Students', value: totalStudents },
  ];
  return (
    <section className="metrics" aria-label="Summary">
      <div className="row">
        {stats.map((s) => (
          <div key={s.label} style={{ textAlign: 'center' }}>
            <div className="num" style={{ fontSize: '28px', fontWeight: '700' }}>{s.value}</div>
            <small>{s.label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function ClassCard({ c, teachers, change, reload }) {
  return (
    <div className={`class-card ${!c.teacher ? 'warning' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <Link to={`/class/${c.id}`} aria-label={`View ${c.name}`}><strong>{c.name}</strong></Link>
        {!c.teacher && <span className="tag unsigned">Needs teacher</span>}
      </div>
      {c.teacher ? (
        <small>{c.teacher.name}</small>
      ) : (
        <select aria-label={`Assign teacher to ${c.name}`} value="" disabled={change.busy} onChange={(e) => {
          change.run(async () => { await api.put(`/admin/classes/${c.id}/teacher`, { teacherId: e.target.value }); await reload(); });
        }}>
          <option value="">Assign a teacher…</option>
          {teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <div className="num">{c.students}</div>
    </div>
  );
}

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
  const [resetting, setResetting] = useState(null);
  const change = useAction();
  if (!data) return <Loading error={error} signIn="/staff" />;
  const save = (what) => async (values) => { await api.post(`/admin/schools/${id}/${what}`, values); await reload(); };
  const actionButtons = (
    <>
      <button type="button" className="btn outline" onClick={() => setAdding('teacher')}>Add teacher</button>
      <button type="button" className="btn primary" disabled={!data.teachers.length} onClick={() => setAdding('class')}>Add class</button>
    </>
  );
  return (
    <StaffPage
      title={data.name} back="/schools"
      actions={actionButtons}
    >
      <SummaryMetrics data={data} />
      <p>{data.code}{data.block && `, ${data.block}`}</p>
      <ErrorNote>{change.error?.message}</ErrorNote>
      <h2>Classes</h2>
      {data.classes.length ? (
        <div className="cards">{data.classes.map((c) => (
          <ClassCard key={c.id} c={c} teachers={data.teachers} change={change} reload={reload} />
        ))}</div>
      ) : <p>{data.teachers.length ? 'No classes yet.' : 'Add a teacher first, then add their class.'}</p>}
      {data.teachers.length > 0 && <><h2>Teachers</h2><ul className="plain">{data.teachers.map((x) => <li key={x.id}><span>{x.name} <small>{x.email}</small></span><button type="button" className="btn quiet" onClick={() => setResetting(x)}>Set new password</button></li>)}</ul></>}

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
