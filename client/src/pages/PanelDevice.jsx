import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Sky } from '../sky.jsx';
import { ErrorNote, Loading, Notebook, useLoad } from '../ui.jsx';
import { Panel } from './Panel.jsx';

/** The classroom screen. Connected once with a code, then it opens its class by itself. */
export function PanelDevice() {
  const { data, error, reload } = useLoad('/panel/me');
  if (!data) return <Loading error={error} />;
  return data.classId ? <Panel device={data.classId} /> : <Connect onDone={reload} />;
}

function Connect({ onDone }) {
  const [pair, setPair] = useState(null);
  const [error, setError] = useState(null);
  const start = useCallback(async () => {
    setError(null);
    try { setPair(await api.post('/panel/pair')); } catch (e) { setError(e); }
  }, []);
  useEffect(() => { start(); }, [start]);
  useEffect(() => {
    if (!pair) return undefined;
    const timer = setInterval(async () => {
      try {
        if ((await api.post('/panel/pair/check', { secret: pair.secret })).ready) onDone();
      } catch (e) {
        if (e.code === 'code_old') start();
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [pair, start, onDone]);
  return (
    <div className="panel">
      <Sky />
      <main className="connect">
        <Notebook />
        <div className="label">
          <h1>Connect this screen</h1>
          <p>Class teacher, on your own phone: open your class, choose <b>Settings</b>, then <b>Connect a screen</b>, and type this code.</p>
          <ErrorNote>{error?.message}</ErrorNote>
          {error ? <button type="button" className="btn primary" onClick={start}>Try again</button> : <p className="code" role="status">{pair ? `${pair.code.slice(0, 3)} ${pair.code.slice(3)}` : '…'}</p>}
          <small>You do this once. No password is typed on this screen, and it can only show the class panel.</small>
          <Link to="/">Back</Link>
        </div>
      </main>
    </div>
  );
}
