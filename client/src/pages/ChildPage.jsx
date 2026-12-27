import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { ProgressView } from '../fx.jsx';
import { dayName, timeText } from '../lang.jsx';
import { ErrorNote, Field, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';

export const STEPS = { talked: 'Talked with the child', called: 'Called the parents', met: 'Met the parents', plan: 'Made a small plan' };
const OUTCOMES = { better: 'It is better now', other_help: 'Other help is needed', left: 'The child left the school' };

/** Everything about one child on one page, for the class teacher. */
export function ChildPage() {
  const { id, studentId } = useParams();
  const { data, error, reload } = useLoad(`/classes/${id}/children/${studentId}`);
  if (!data) return <Loading error={error} signIn="/staff" />;
  const { progress: p } = data;
  const first = data.name.split(' ')[0];
  return (
    <StaffPage title={data.name} subtitle={`Roll number ${data.rollNo}`} back={`/class/${id}?tab=students`}>
      <div className="split">
        <section className="stack">
          <section className="card stack"><h2>The last 5 weeks</h2><ProgressView progress={p} name={first} /></section>
          <section className="card stack">
            <h2>Did not understand</h2>
            {p.stuck.length ? <ul className="ruled">{p.stuck.map((s) => <li key={s.id}><span><b>{s.subject}</b> {s.stuck || s.title} <small>{dayName(s.dueOn)}</small></span><span className={`tag ${s.explained ? 'done' : 'unsigned'}`}>{s.explained ? 'Explained' : 'Waiting'}</span></li>)}</ul> : <p>Nothing marked in the last 5 weeks.</p>}
          </section>
        </section>
        <aside>{data.support === undefined ? <section className="card stack"><h2>Support plan</h2><p>{data.planOpen ? 'The class teacher has an open plan for this child.' : 'There is no open plan for this child.'}</p><small>Only the class teacher sees the steps and notes.</small></section> : <Support path={`/classes/${id}/children/${studentId}/support`} support={data.support} name={first} reload={reload} />}</aside>
      </div>
    </StaffPage>
  );
}

function Support({ path, support, name, reload }) {
  const { busy, error, run } = useAction();
  const [kind, setKind] = useState(null);
  const [ending, setEnding] = useState(false);
  const add = (e) => {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get('note');
    run(async () => { await api.post(path, { kind, note }); setKind(null); await reload(); });
  };
  const end = (outcome) => run(async () => { await api.put(path, { outcome }); setEnding(false); await reload(); });
  return (
    <section className="card stack support">
      <h2>Support plan</h2>
      <p>{support ? `Open since ${timeText(support.openedAt)}. Write down each step, so the next one is clear.` : `If ${name} needs help, start with one small step.`}</p>
      {support && <ol className="steps">{support.steps.map((s, i) => <li key={i}><b>{STEPS[s.kind]}</b>{s.note && <p>{s.note}</p>}<small>{s.by}, {timeText(s.at)}</small></li>)}</ol>}
      <div className="step-pick" role="group" aria-label="What did you do?">{Object.entries(STEPS).map(([value, text]) => <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(kind === value ? null : value)}>{text}</button>)}</div>
      {kind && (
        <form className="plain-form" onSubmit={add}>
          <Field label="Short note (optional)" hint="Write what will happen next, not a judgement."><textarea name="note" rows="3" maxLength="300" placeholder="Will do homework at school before the last bell" /></Field>
          <button className="btn primary" disabled={busy}>Save this step</button>
        </form>
      )}
      <ErrorNote>{error?.message}</ErrorNote>
      {support && !ending && <button type="button" className="btn outline" onClick={() => setEnding(true)}>End the plan</button>}
      {ending && <div className="stack"><b>How did it end?</b>{Object.entries(OUTCOMES).map(([value, text]) => <button type="button" key={value} className="btn outline" disabled={busy} onClick={() => end(value)}>{text}</button>)}</div>}
      <small>Only the class teacher reads these notes. Parents, the class screen and the admin never see them.</small>
    </section>
  );
}
