import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { Icon } from './icons.jsx';
import { errorText, useLang } from './lang.jsx';
import { Sky } from './sky.jsx';

/** Load data for a page. `reload` refreshes it without clearing the screen. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null });
  const latest = useRef(path);
  latest.current = path;
  const reload = useCallback(async () => {
    try {
      const data = await api.get(path);
      if (latest.current === path) setState({ data, error: null });
    } catch (error) {
      if (latest.current === path) setState((s) => ({ ...s, error }));
    }
  }, [path]);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

export function Loading({ error, signIn }) {
  // The free server sleeps when nobody uses it, and an empty "Loading" for a minute looks broken.
  const [slow, setSlow] = useState(false);
  const { lang, t } = useLang();
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(timer); }, []);
  if (error?.status === 401 && signIn) return <main className="center"><Sky /><p>Please sign in.</p><Link className="btn primary" to={signIn}>Sign in</Link></main>;
  if (error?.code === 'change_password') return <main className="center"><Sky /><p>{error.message}.</p><Link className="btn primary" to="/staff">Choose a password</Link></main>;
  return <main className="center"><Sky /><Notebook mood={error ? 'calm' : 'happy'} /><p role={error ? 'alert' : 'status'}>{error ? (lang === 'hi' ? errorText(error, t) : error.message) : slow ? t('पोर्टल शुरू हो रहा है। एक मिनट तक लग सकता है, इस पेज को खुला रखें…', 'Waking up the portal. This can take up to a minute, please keep this page open…') : t('खुल रहा है…', 'Loading…')}</p>
    {error && error.status !== 403 && error.status !== 404 && <button type="button" className="btn primary" onClick={() => window.location.reload()}>{t('दोबारा कोशिश करें', 'Try again')}</button>}</main>;
}

/** Runs one action at a time and keeps its error message. `run` gives true when it worked. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (action) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try { await action(); return true; } catch (e) { setError(e); return false; } finally { setBusy(false); }
  };
  return { busy, error, run };
}

export const ErrorNote = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);

export function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} onClose={onClose} aria-label={title}>
      <header><h2>{title}</h2><button type="button" className="btn quiet" onClick={() => ref.current.close()} aria-label="Close">✕</button></header>
      {children}
    </dialog>
  );
}

export function PasswordForm({ currentLabel = 'Current password', onDone }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => { await api.post('/auth/password', values); await onDone(); });
  };
  return (
    <form onSubmit={submit}>
      <Field label={currentLabel}><input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 8 characters, for example three words that do not belong together. Not your name."><input name="password" type="password" autoComplete="new-password" required minLength="8" /></Field>
      <ErrorNote>{error?.message}</ErrorNote>
      <button className="btn primary" disabled={busy}>Change password</button>
    </form>
  );
}

function ChangePassword({ onClose }) {
  const [done, setDone] = useState(false);
  return (
    <Dialog title="Change password" onClose={onClose}>
      {done ? <p role="status">Your password is changed. Other devices are signed out.</p> : <PasswordForm onDone={() => setDone(true)} />}
    </Dialog>
  );
}

/** The frame of every staff page: a bar at the top on a computer, at the bottom on a phone. nav: [{ key, name, icon, active, onOpen }] */
export function StaffPage({ title, subtitle, back, nav = [], actions, children }) {
  const [changing, setChanging] = useState(false);
  const [account, setAccount] = useState(false);
  const signOut = async () => {
    await api.post('/auth/logout', { kind: 'staff' });
    window.location.assign('/');
  };
  return (
    <div className="shell">
      <Sky />
      <header className="top">
        <Link to={back ?? '/staff'} className="brand">{back && <Icon name="back" />}<b>easyStudy</b></Link>
        {nav.length > 0 && (
          <nav aria-label="Pages">{nav.map((n) => (
            <button type="button" key={n.key} aria-current={n.active ? 'page' : undefined} onClick={n.onOpen}><Icon name={n.icon} /><span>{n.name}</span></button>
          ))}</nav>
        )}
        <button type="button" className="account" onClick={() => setAccount(true)}><Icon name="account" /><span>Account</span></button>
      </header>
      <main className="page">
        <div className="page-head"><div><h1>{title}</h1>{subtitle && <p className="subtitle">{subtitle}</p>}</div><div className="row">{actions}</div></div>
        {children}
      </main>
      {account && (
        <Dialog title="Account" onClose={() => setAccount(false)}>
          <div className="stack">
            <button type="button" className="btn outline" onClick={() => { setAccount(false); setChanging(true); }}>Change password</button>
            <Link className="btn outline" to="/help?for=teacher">Help</Link>
            <button type="button" className="btn primary" onClick={signOut}>Sign out</button>
          </div>
        </Dialog>
      )}
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </div>
  );
}

/** A number that answers one question. */
export const Stat = ({ value, label, tone = '' }) => <div className={`stat ${tone}`}><b>{value}</b><span>{label}</span></div>;

export const STATUS = {
  done: ['किया', 'Done'],
  not_done: ['नहीं किया', 'Not done'],
  unsigned: ['साइन नहीं हुआ', 'Not signed'],
  excused: ['छूट', 'Excused'],
};
export const StatusTag = ({ status, t = (_hi, en) => en }) => <span className={`tag ${status}`}>{t(...STATUS[status])}</span>;

export const MARKS = [['verified', 'Notebook checked'], ['not_done', 'Not done'], ['absent', 'Absent'], ['excused', 'Excused'], ['diary', 'Signed in diary']];

export const RELATIONS = { mother: 'Mother', father: 'Father', guardian: 'Guardian' };

export const REASONS = {
  not_understood: ['समझ नहीं आया', 'Did not understand'],
  ill: ['बीमार था / थी', 'Was ill'],
  away: ['घर से बाहर थे', 'Family was away'],
  other: ['कोई और कारण', 'Another reason'],
};

export function Goal({ goal, t = (_hi, en) => en }) {
  return (
    <div className="goal">
      <div className="goal-line"><strong>{t('इस हफ़्ते का लक्ष्य', 'This week’s goal')}</strong><b>{goal.percent}% / {goal.target}%</b></div>
      <div className="meter" role="img" aria-label={`${goal.percent}% of homework done, goal ${goal.target}%`}>
        <i style={{ width: `${goal.percent}%` }} /><em style={{ left: `${goal.target}%` }} />
      </div>
      <p>{goal.reached ? t('लक्ष्य पूरा! इनाम:', 'Goal reached! Reward:') : t('इनाम:', 'Reward:')} {goal.reward}</p>
      {goal.waiting && goal.percent > 0 && <small>{t('आधे से ज़्यादा साइन अभी बाकी हैं।', 'More than half of the signs are still missing.')}</small>}
    </div>
  );
}

/** The class notebook. On the panel it is the talking bot. */
export function Notebook({ mood = 'happy', talking = false }) {
  return (
    <svg className={`notebook${talking ? ' talking' : ''}`} viewBox="0 0 200 220" aria-hidden="true">
      <ellipse cx="102" cy="208" rx="66" ry="8" fill="#17324d" opacity=".25" />
      <path d="M36 118c-20 4-26 22-18 38" fill="none" stroke="#17324d" strokeWidth="8" strokeLinecap="round" />
      <path d={mood === 'happy' ? 'M166 118c22-6 28-30 20-48' : 'M166 118c20 4 26 22 18 38'} fill="none" stroke="#17324d" strokeWidth="8" strokeLinecap="round" />
      <path d="M78 186v18M124 186v18" stroke="#17324d" strokeWidth="9" strokeLinecap="round" />
      <rect x="44" y="26" width="126" height="164" rx="12" fill="#e9edff" />
      <rect x="36" y="20" width="126" height="164" rx="12" fill="#ffcf33" />
      <path d="M48 20h12v164H48a12 12 0 0 1-12-12V32a12 12 0 0 1 12-12z" fill="#e8ae10" />
      <rect x="74" y="36" width="74" height="34" rx="5" fill="#fff" />
      <path d="M82 48h58M82 59h38" stroke="#b9c4ee" strokeWidth="4" strokeLinecap="round" />
      <circle cx="92" cy="106" r="9" fill="#17324d" /><circle cx="132" cy="106" r="9" fill="#17324d" />
      <circle cx="95" cy="103" r="3" fill="#fff" /><circle cx="135" cy="103" r="3" fill="#fff" />
      <path className="mouth" d={mood === 'happy' ? 'M92 130q20 26 40 0z' : 'M98 138q14-9 28 0'} fill={mood === 'happy' ? '#c4343a' : 'none'} stroke="#17324d" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
