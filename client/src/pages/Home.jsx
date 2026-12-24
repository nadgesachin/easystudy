import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { LangButton, useLang } from '../lang.jsx';
import { ErrorNote, Field, Loading, Notebook, PasswordForm, StaffPage, useAction, useLoad } from '../ui.jsx';

export function Home() {
  const { t } = useLang();
  return (
    <div className="cover">
      <header className="cover-top"><b>easyStudy</b><LangButton /></header>
      <main className="cover-main">
        <Notebook />
        <div className="label">
          <h1>{t('होमवर्क डायरी', 'Homework diary')}</h1>
          <p>{t('आप कौन हैं?', 'Who are you?')}</p>
          <Link className="btn primary big" to="/parent">{t('मैं पेरेंट हूँ', 'I am a parent')}</Link>
          <Link className="btn outline big" to="/staff">{t('मैं टीचर हूँ', 'I am a teacher')}</Link>
        </div>
      </main>
    </div>
  );
}

export function StaffHome() {
  const { data, error, reload } = useLoad('/auth/me');
  if (!data) return <Loading error={error} />;
  if (!data.staff) return <SignIn onDone={reload} />;
  if (data.staff.mustChangePassword) return <FirstPassword onDone={reload} />;
  if (data.staff.role === 'school') return <Navigate to={`/schools/${data.staff.school}`} replace />;
  if (data.staff.role === 'admin') return <Navigate to="/schools" replace />;
  return <MyClasses name={data.staff.name} />;
}

function SignIn({ onDone }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const { busy, error, run } = useAction();
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await api.post('/auth/login', form); await onDone(); });
  };
  return (
    <div className="cover">
      <header className="cover-top"><Link to="/"><b>easyStudy</b></Link></header>
      <main className="cover-main">
        <form className="label" onSubmit={submit}>
          <h1>Teacher sign in</h1>
          <Field label="Email or login ID"><input name="email" type="email" autoComplete="username" required value={form.email} onChange={set} /></Field>
          <Field label="Password"><input name="password" type="password" autoComplete="current-password" required value={form.password} onChange={set} /></Field>
          <ErrorNote>{error?.message}</ErrorNote>
          <button className="btn primary big" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </main>
    </div>
  );
}

function FirstPassword({ onDone }) {
  return (
    <div className="cover">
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
        {data.map((c) => (
          <button type="button" key={c.id} className="class-card" onClick={() => navigate(`/class/${c.id}`)}>
            <strong>{c.name}</strong><span>{c.school}</span>
          </button>
        ))}
      </div>
    </StaffPage>
  );
}
