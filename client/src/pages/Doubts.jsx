import { useState } from 'react';
import { api } from '../api.js';
import { SubjectIcon, subjectLook } from '../fx.jsx';
import { dayName } from '../lang.jsx';
import { ErrorNote, useAction, useLoad } from '../ui.jsx';

/** What the class did not understand, as parents marked it last night. One tap tells those parents it was explained again. */
export function Doubts({ id }) {
  const { data, error, reload } = useLoad(`/classes/${id}/doubts`);
  const [told, setTold] = useState(null);
  const action = useAction();
  if (!data) return error ? <ErrorNote>{error.message}</ErrorNote> : null;
  const waiting = data.filter((d) => !d.explained);
  const explain = (d) => action.run(async () => {
    const { children } = await api.post(`/homework/${d.id}/explained`);
    setTold(`${d.subject}: the parents of ${children} ${children === 1 ? 'child' : 'children'} can now see that you explained it again.`);
    await reload();
  });
  if (!waiting.length && !told) return null;
  return (
    <section className="doubts">
      {waiting.length > 0 && <h2>Stuck questions <span className="tag unsigned">{waiting.length}</span></h2>}
      {told && <p className="success" role="status">{told}</p>}
      <ErrorNote>{action.error?.message}</ErrorNote>
      <ul>{waiting.map((d) => (
        <li key={d.id} className={subjectLook(d.subject).tone}>
          <span className="book"><SubjectIcon name={d.subject} /></span>
          <div>
            <h3>{d.subject}{d.questions.length > 0 && `: question ${d.questions.join(', ')}`}</h3>
            <p>{d.title}. Due {dayName(d.dueOn)}</p>
            <details><summary>{d.count} {d.count === 1 ? 'child is' : 'children are'} stuck</summary><p>{d.children.map((c) => `${c.name}${c.stuck ? ` (${c.stuck})` : ''}`).join(', ')}</p></details>
          </div>
          <button type="button" className="btn primary" disabled={action.busy} onClick={() => explain(d)}>I explained it again</button>
        </li>
      ))}</ul>
    </section>
  );
}
