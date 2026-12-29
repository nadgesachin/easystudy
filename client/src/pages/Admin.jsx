import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { readTeachers } from '../classList.js';
import { saveLogins } from '../loginSheet.js';
import { dayName } from '../lang.jsx';
import { Kite } from '../sky.jsx';
import { SchoolReport } from './SchoolReport.jsx';
import { SchoolToday } from './SchoolToday.jsx';
import { Dialog, ErrorNote, Field, Loading, StaffPage, Stat, useAction, useLoad } from '../ui.jsx';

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

const ago = (day) => (day ? dayName(day).replace(/^\w+, /, '') : 'Never');

/** The two pages of the main admin. */
export const mainNav = (active, navigate) => [['schools', 'Schools', 'schools'], ['system', 'System', 'settings']].map(([key, name, icon]) => ({ key, name, icon, active: key === active, onOpen: () => navigate(`/${key}`) }));

export function SchoolList() {
  const navigate = useNavigate();
  const { data, error, reload } = useLoad('/admin/schools');
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const sync = useAction();
  const [dialog, setDialog] = useState(null);
  if (!data) return <Loading error={error} signIn="/admin" />;
  const words = search.trim().toLowerCase();
  const active = data.filter((s) => s.week > 0);
  const started = data.filter((s) => s.classes > 0 && !s.week);
  const groups = { all: data, active, quiet: started, none: data.filter((s) => !s.classes) };
  const shown = groups[show].filter((s) => `${s.name} ${s.code} ${s.block} ${s.district}`.toLowerCase().includes(words))
    // Schools that use the portal come first; the rest keep their order.
    .sort((a, b) => Number(b.week > 0) - Number(a.week > 0) || Number(b.classes > 0) - Number(a.classes > 0));
  const sum = (key) => data.reduce((n, s) => n + s[key], 0);
  return (
    <StaffPage
      title="Schools" subtitle="Which schools use the portal, and who needs help"
      nav={mainNav('schools', navigate)}
      actions={<>
        <button type="button" className="btn outline" disabled={sync.busy} onClick={() => sync.run(async () => { await api.post('/admin/schools/sync'); await reload(); })}>{sync.busy ? 'Updating…' : 'Update school list'}</button>
        <button type="button" className="btn outline" onClick={() => setDialog('school')}>Add school</button>
        <button type="button" className="btn primary" onClick={() => setDialog('logins')}>School logins</button>
      </>}
    >
      <ErrorNote>{sync.error?.message}</ErrorNote>
      <div className="stats">
        <Stat value={`${active.length} / ${data.length}`} label="schools gave homework this week" />
        <Stat value={sum('classes')} label="classes" />
        <Stat value={sum('students')} label="students" />
        <Stat value={sum('students') ? `${Math.round((sum('registered') / sum('students')) * 100)}%` : '–'} label="children with a registered parent" />
      </div>
      <section className="card stack">
        <div className="row between">
          <div className="row">{[['all', 'All'], ['active', 'Active this week'], ['quiet', 'Stopped or not started'], ['none', 'No class yet']].map(([key, name]) => (
            <button type="button" key={key} className="btn outline small" aria-pressed={show === key} onClick={() => setShow(key)}>{name} ({groups[key].length})</button>
          ))}</div>
          <input className="search" type="search" aria-label="Search by name, code or block" placeholder="Search name, code or block" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="school-grid">{shown.map((s, i) => (
          <Link key={s.id} to={`/schools/${s.id}`} className={`school-card${s.week ? ' live' : ''}`}>
            <Kite n={i} pale={!s.week} tail={false} />
            <h3>{s.name}</h3>
            <p className="chips"><span>{s.code}</span>{s.block && <span>{s.block}</span>}</p>
            {s.classes > 0 ? <p className="school-numbers"><span><b>{s.classes}</b> {s.classes === 1 ? 'class' : 'classes'}</span><span><b>{s.students}</b> students</span><span><b>{s.registered}</b> registered</span></p> : <p>No class yet</p>}
            <p className="school-foot"><span>Last homework: {s.last ? ago(s.last) : 'never'}</span><span>Login: {LOGIN[s.login].toLowerCase()}</span></p>
          </Link>
        ))}</div>
        {!shown.length && <p>No school matches.</p>}
      </section>
      {dialog === 'logins' && <SchoolLogins schools={data} onChange={reload} onClose={() => setDialog(null)} />}
      {dialog === 'school' && (
        <AddForm title="Add school" onClose={() => setDialog(null)} onSave={async (values) => { await api.post('/admin/schools', values); await reload(); }} fields={<>
          <Field label="School name"><input name="name" required maxLength="200" /></Field>
          <Field label="UDISE code (optional)"><input name="code" maxLength="40" /></Field>
          <Field label="Block (optional)"><input name="block" maxLength="100" /></Field>
        </>} />
      )}
    </StaffPage>
  );
}

function AddForm({ title, fields, onSave, onClose, button = 'Save' }) {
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
        <button className="btn primary" disabled={busy}>{button}</button>
      </form>
    </Dialog>
  );
}

const TABS = [['today', 'Today', 'homework'], ['classes', 'Classes', 'classes'], ['teachers', 'Teachers', 'students'], ['holidays', 'Holidays', 'calendar'], ['report', 'Report', 'report']];

export function SchoolPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useLoad(`/admin/schools/${id}`);
  const tab = params.get('tab') ?? 'today';
  if (!data) return <Loading error={error} signIn="/admin" />;
  return (
    <StaffPage
      title={data.name} subtitle={`${data.code}${data.block ? `, ${data.block}` : ''}`} back={data.login && '/schools'}
      nav={TABS.map(([key, name, icon]) => ({ key, name, icon, active: tab === key, onOpen: () => setParams({ tab: key }, { replace: true }) }))}
    >
      {tab === 'today' && <SchoolToday id={id} openClasses={() => setParams({ tab: 'classes' })} />}
      {tab === 'report' && <SchoolReport id={id} today={data.today} />}
      {tab === 'classes' && <Classes school={data} reload={reload} openTeachers={() => setParams({ tab: 'teachers' })} />}
      {tab === 'teachers' && <Teachers school={data} reload={reload} />}
      {tab === 'holidays' && <Holidays key={data.holidays.length} school={data} reload={reload} />}
    </StaffPage>
  );
}

function Classes({ school, reload, openTeachers }) {
  const [dialog, setDialog] = useState(null); // { kind, room }
  const [login, setLogin] = useState(null);
  const change = useAction();
  const { classes, teachers } = school;
  const students = classes.reduce((n, c) => n + c.students, 0);
  const registered = classes.reduce((n, c) => n + c.registered, 0);
  const close = () => setDialog(null);
  const classFields = (room) => <>
    <Field label="Class"><input name="grade" required maxLength="20" placeholder="5" defaultValue={room?.grade} /></Field>
    <Field label="Section"><input name="section" required maxLength="10" placeholder="A" defaultValue={room?.section} /></Field>
  </>;
  return (
    <>
      <div className="stats">
        <Stat value={`${classes.filter((c) => c.ready).length} / ${classes.length}`} label={`classes have homework for ${dayName(school.nextDue)}`} />
        <Stat value={students} label="students" />
        <Stat value={students ? `${Math.round((registered / students) * 100)}%` : '–'} label="children with a registered parent" />
        <Stat value={teachers.length} label="teachers" />
      </div>
      <section className="card stack">
        <div className="row between"><h2>Classes</h2><button type="button" className="btn primary" disabled={!teachers.length} onClick={() => setDialog({ kind: 'add' })}>Add class</button></div>
        <ErrorNote>{change.error?.message}</ErrorNote>
        {!teachers.length && <div className="row"><p>First add the teachers, then the classes.</p><button type="button" className="btn outline" onClick={openTeachers}>Add teachers</button></div>}
        {teachers.length > 0 && !classes.length && <p>No classes yet. Add the first one and choose its class teacher.</p>}
        <div className="class-grid">{classes.map((c) => (
          <article key={c.id}>
            <div className="row between"><h3><Link to={`/class/${c.id}`}>Class {c.name}</Link></h3><span className={`tag ${c.ready ? 'done' : 'unsigned'}`}>{c.ready ? 'Homework given' : 'No homework yet'}</span></div>
            <Field label="Class teacher">
              <select value={c.teacher?.id ?? ''} disabled={change.busy} onChange={(e) => change.run(async () => { await api.put(`/admin/classes/${c.id}/teacher`, { teacherId: e.target.value }); await reload(); })}>
                {!c.teacher && <option value="">No teacher</option>}
                {teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </Field>
            <p>{c.registered} of {c.students} children have a registered parent</p>
            <p>{c.subjects.length ? c.subjects.map((s) => s.name).join(', ') : 'The class teacher gives all subjects'}</p>
            <div className="row"><button type="button" className="btn outline small" onClick={() => setDialog({ kind: 'subjects', room: c })}>Subject teachers</button><button type="button" className="btn quiet" onClick={() => setDialog({ kind: 'edit', room: c })}>Edit</button></div>
          </article>
        ))}</div>
      </section>
      {school.login && (
        <section className="card row between">
          <span>Admin teacher’s login: <b>{school.login.email ?? 'not made'}</b>{school.login.email && ` (${LOGIN[school.login.state].toLowerCase()})`}</span>
          <button type="button" className="btn outline" onClick={() => setLogin([])}>{school.login.email ? 'Set new password' : 'Make login'}</button>
        </section>
      )}
      {login && (
        <Dialog title={`Admin login of ${school.name}`} onClose={() => setLogin(null)}>
          {login.length ? <Handout login={login[0]} /> : (
            <>
              <p>{school.login.email ? 'The school’s admin teacher is signed out and the old password stops working.' : 'The admin teacher can add teachers and classes in this school only.'}</p>
              <ErrorNote>{change.error?.message}</ErrorNote>
              <button type="button" className="btn primary" disabled={change.busy} onClick={() => change.run(async () => { setLogin(await api.post('/admin/school-logins', { schoolIds: [school.id], renew: 'any' })); await reload(); })}>Make password</button>
            </>
          )}
        </Dialog>
      )}
      {dialog?.kind === 'add' && (
        <AddForm title="Add class" onClose={close} onSave={async (values) => { await api.post(`/admin/schools/${school.id}/classes`, values); await reload(); }} fields={<>
          {classFields()}
          <Field label="Class teacher"><select name="teacherId" required>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        </>} />
      )}
      {dialog?.kind === 'edit' && (
        <AddForm title={`Edit class ${dialog.room.name}`} onClose={close} onSave={async (values) => { await api.put(`/admin/classes/${dialog.room.id}`, values); await reload(); }} fields={<>
          {classFields(dialog.room)}
          {!dialog.room.students && <button type="button" className="btn quiet" onClick={() => change.run(async () => { await api.del(`/admin/classes/${dialog.room.id}`); close(); await reload(); })}>Delete this empty class</button>}
        </>} />
      )}
      {dialog?.kind === 'subjects' && <Subjects room={dialog.room} teachers={teachers} onClose={close} onSaved={reload} />}
    </>
  );
}

function Subjects({ room, teachers, onClose, onSaved }) {
  const [rows, setRows] = useState(room.subjects.length ? room.subjects.map((s) => ({ name: s.name, teacherId: s.teacherId ?? '' })) : [{ name: '', teacherId: '' }]);
  const { busy, error, run } = useAction();
  const set = (i, value) => setRows(rows.map((r, n) => (n === i ? { ...r, ...value } : r)));
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await api.put(`/admin/classes/${room.id}/subjects`, { subjects: rows.filter((r) => r.name.trim()) }); await onSaved(); onClose(); });
  };
  return (
    <Dialog title={`Subject teachers of ${room.name}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>A subject teacher gives and checks homework in this class. Children, parents and settings stay with the class teacher.</p>
        {rows.map((r, i) => (
          <div className="pair" key={i}>
            <input aria-label={`Subject ${i + 1}`} placeholder="Maths" maxLength="40" value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
            <select aria-label={`Teacher of subject ${i + 1}`} value={r.teacherId} onChange={(e) => set(i, { teacherId: e.target.value })}><option value="">Class teacher</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </div>
        ))}
        <button type="button" className="btn quiet" onClick={() => setRows([...rows, { name: '', teacherId: '' }])}>+ Another subject</button>
        <small>To remove a subject, empty its name.</small>
        <ErrorNote>{error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>Save</button>
      </form>
    </Dialog>
  );
}

const Handout = ({ login }) => (
  <div role="status" className="stack">
    <p>Login ID: <b>{login.email}</b></p>
    <p>Password: <b>{login.password}</b></p>
    <p>It is shown only now. They choose their own password at the first sign-in.</p>
  </div>
);

function Teachers({ school, reload }) {
  const [dialog, setDialog] = useState(null); // 'add' or { teacher, login?, leaving? }
  const { busy, error, run } = useAction();
  const teacher = dialog?.teacher;
  return (
    <section className="card stack">
      <div className="row between"><h2>Teachers</h2><button type="button" className="btn primary" onClick={() => setDialog('add')}>Add teachers</button></div>
      {!school.teachers.length && <p>No teachers yet. Paste all their names at once, and each gets a login.</p>}
      {school.teachers.length > 0 && <div className="scroll"><table>
        <thead><tr><th>Name</th><th>Login ID</th><th>Login</th><th></th></tr></thead>
        <tbody>{school.teachers.map((x) => (
          <tr key={x.id}><td><b>{x.name}</b></td><td>{x.email}</td><td>{LOGIN[x.login]}</td><td className="end"><button type="button" className="btn quiet" onClick={() => setDialog({ teacher: x })}>New password</button><button type="button" className="btn quiet" onClick={() => setDialog({ teacher: x, leaving: true })}>Remove</button></td></tr>
        ))}</tbody>
      </table></div>}
      {dialog === 'add' && <AddTeachers school={school} onClose={() => setDialog(null)} onSaved={reload} />}
      {teacher && (
        <Dialog title={dialog.leaving ? `Remove ${teacher.name}?` : `New password for ${teacher.name}`} onClose={() => setDialog(null)}>
          {dialog.login ? <Handout login={dialog.login} /> : (
            <>
              <p>{dialog.leaving ? 'They can no longer sign in. Homework they gave stays, and their subjects go to the class teacher.' : 'They are signed out everywhere and the old password stops working.'}</p>
              <ErrorNote>{error?.message}</ErrorNote>
              {dialog.leaving
                ? <button type="button" className="btn danger" disabled={busy} onClick={() => run(async () => { await api.del(`/admin/teachers/${teacher.id}`); setDialog(null); await reload(); })}>Remove teacher</button>
                : <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => { setDialog({ teacher, login: await api.put(`/admin/teachers/${teacher.id}/password`, {}) }); await reload(); })}>Make password</button>}
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}

function AddTeachers({ school, onClose, onSaved }) {
  const [text, setText] = useState('');
  const [made, setMade] = useState([]);
  const [failed, setFailed] = useState([]);
  const { busy, error, run } = useAction();
  const list = readTeachers(text);
  const save = () => saveLogins(made.length ? made : [], { file: 'easyStudy-teacher-logins.xlsx', page: '/staff' });
  const add = () => run(async () => {
    const logins = [];
    const problems = [];
    try {
      for (const t of list) {
        try {
          logins.push({ school: school.name, code: school.code, ...await api.post(`/admin/schools/${school.id}/teachers`, t) });
        } catch (e) {
          if (e.status !== 400 && e.status !== 409) throw e;
          problems.push({ ...t, why: e.message });
        }
      }
    } finally {
      setMade(logins);
      setFailed(problems);
      await onSaved();
    }
  });
  if (made.length || failed.length) {
    return (
      <Dialog wide title="Teacher logins" onClose={onClose}>
        {made.length > 0 && <><p className="success" role="status">{made.length} added. The passwords are shown only now, so save the Excel file or write them down.</p>
          <div className="scroll"><table><thead><tr><th>Name</th><th>Login ID</th><th>First password</th></tr></thead><tbody>{made.map((m) => <tr key={m.id}><td>{m.name}</td><td>{m.email}</td><td><b>{m.password}</b></td></tr>)}</tbody></table></div>
          <button type="button" className="btn primary" onClick={save}>Download Excel</button></>}
        {failed.length > 0 && <div className="error">{failed.map((f) => <p key={f.name + f.email}>{f.name}: {f.why}</p>)}</div>}
        <ErrorNote>{error?.message}</ErrorNote>
      </Dialog>
    );
  }
  return (
    <Dialog title="Add teachers" onClose={onClose}>
      <Field label="Names, one per line" hint="Put an email after the name if the teacher has one. Without it, a login ID is made from the name."><textarea rows="7" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Priya Patel\nRamesh Joshi ramesh@example.com'} /></Field>
      <ErrorNote>{error?.message}</ErrorNote>
      <button type="button" className="btn primary" disabled={busy || !list.length} onClick={add}>{busy ? 'Making logins…' : list.length > 1 ? `Add ${list.length} teachers` : 'Add teacher'}</button>
    </Dialog>
  );
}

function Holidays({ school, reload }) {
  const { busy, error, run } = useAction();
  const save = (holidays) => run(async () => { await api.put(`/admin/schools/${school.id}/holidays`, { holidays }); await reload(); });
  const add = (e) => {
    e.preventDefault();
    const { day, name } = Object.fromEntries(new FormData(e.currentTarget));
    save([...school.holidays, { day, name }]);
  };
  return (
    <section className="card stack narrow">
      <h2>Holidays</h2>
      <p>Homework is never set for a Sunday or one of these days by itself. Teachers see the holiday when they choose a date.</p>
      {school.holidays.length > 0 && <ul className="plain">{school.holidays.map((h) => <li key={h.day}><span><b>{h.name}</b> {dayName(h.day)}</span><button type="button" className="btn quiet" disabled={busy} onClick={() => save(school.holidays.filter((x) => x.day !== h.day))}>Remove</button></li>)}</ul>}
      <form onSubmit={add} className="stack">
        <div className="pair"><input name="day" type="date" aria-label="Date" required min={school.today} /><input name="name" aria-label="Holiday name" required maxLength="60" placeholder="Republic Day" /></div>
        <ErrorNote>{error?.message}</ErrorNote>
        <button className="btn primary" disabled={busy}>Add holiday</button>
      </form>
    </section>
  );
}
