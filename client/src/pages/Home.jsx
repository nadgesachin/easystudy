import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Kite, Sky } from '../sky.jsx';
import { ErrorNote, Field, Loading, Notebook, PasswordForm, StaffPage, useAction, useLoad } from '../ui.jsx';

const Flyer = () => <div className="flyer" aria-hidden="true">{[0, 2, 3, 1].map((n) => <Kite key={n} n={n} />)}<Notebook /></div>;

export function Home() {
  return (
    <div className="cover"><Sky />
      <header className="cover-top"><b>easyStudy</b></header>
      <main className="cover-main">
        <Flyer />
        <div className="label">
          <h1>Homework diary</h1>
          <p>Who are you?</p>
          <Link className="btn primary big" to="/parent">I am a parent</Link>
          <Link className="btn outline big" to="/staff">I am a teacher</Link>
          <Link className="btn outline big" to="/admin">Admin login</Link>
          <Link className="quiet-link" to="/panel">This is a classroom screen</Link>
          <p className="foot-links"><Link to="/help">How it works</Link><Link to="/privacy">Privacy</Link></p>
        </div>
      </main>
    </div>
  );
}

/** One sign-in for all staff. /admin only names it clearly for the main admin and the schools' admin teachers. */
export function StaffHome({ admin = false }) {
  const { data, error, reload } = useLoad('/auth/me');
  if (!data) return <Loading error={error} />;
  if (!data.staff) return <SignIn admin={admin} onDone={reload} />;
  if (data.staff.mustChangePassword) return <FirstPassword onDone={reload} />;
  if (data.staff.role === 'school') return <Navigate to={`/schools/${data.staff.school}`} replace />;
  if (data.staff.role === 'admin') return <Navigate to="/schools" replace />;
  return <MyClasses name={data.staff.name} />;
}

function SignIn({ admin, onDone }) {
  const [form, setForm] = useState({ email: '', password: '', keep: false });
  const { busy, error, run } = useAction();
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await api.post('/auth/login', form); await onDone(); });
  };
  return (
    <div className="cover"><Sky />
      <header className="cover-top"><Link to="/"><b>easyStudy</b></Link></header>
      <main className="cover-main">
        <form className="label" onSubmit={submit}>
          <h1>{admin ? 'Admin sign in' : 'Teacher sign in'}</h1>
          {admin && <p>For the main admin and the admin teacher of each school.</p>}
          <Field label="Email or login ID"><input name="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck="false" required value={form.email} onChange={set} /></Field>
          <Field label="Password"><input name="password" type="password" autoComplete="current-password" required value={form.password} onChange={set} /></Field>
          <label className="check"><input type="checkbox" checked={form.keep} onChange={(e) => setForm({ ...form, keep: e.target.checked })} /><span>Keep me signed in for 30 days. Only on your own phone or computer.</span></label>
          <ErrorNote>{error?.message}</ErrorNote>
          <button className="btn primary big" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <Link to={admin ? '/staff' : '/admin'}>{admin ? 'I am a teacher' : 'I am an admin'}</Link>
        </form>
      </main>
    </div>
  );
}

function FirstPassword({ onDone }) {
  return (
    <div className="cover"><Sky />
      <header className="cover-top"><b>easyStudy</b></header>
      <main className="cover-main">
        <div className="label">
          <h1>Choose your own password</h1>
          <p>The password you were given works only for this step.</p>
          <PasswordForm currentLabel="Password you were given" onDone={onDone} />
        </div>
      </main>
    </div>
  );
}

function MyClasses({ name }) {
  const { data, error } = useLoad('/classes');
  const navigate = useNavigate();
  if (!data) return <Loading error={error} />;
  if (data.length === 1) return <Navigate to={`/class/${data[0].id}`} replace />;
  return (
    <StaffPage title={`Hello, ${name}`}>
      {!data.length && <p>No class is linked to you yet. Ask your school admin to add one.</p>}
      <div className="cards">
        {data.map((c, i) => (
          <button type="button" key={c.id} className="class-card" onClick={() => navigate(`/class/${c.id}`)}>
            <Kite n={i} tail={false} /><strong>{c.name}</strong><span>{c.subjects.length ? c.subjects.join(', ') : c.school}</span>
          </button>
        ))}
      </div>
    </StaffPage>
  );
}
