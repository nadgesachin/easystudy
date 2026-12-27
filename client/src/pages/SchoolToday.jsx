import { Link } from 'react-router-dom';
import { CountUp, Ring } from '../fx.jsx';
import { Icon } from '../icons.jsx';
import { dayName } from '../lang.jsx';
import { Loading, useLoad } from '../ui.jsx';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** Only what someone can act on, the most urgent first. */
function needs(c) {
  const list = [];
  if (!c.teacher) list.push('has no class teacher');
  if (!c.students) return [...list, 'has no students yet'];
  if (!c.registered) list.push('has no registered parent yet');
  if (!c.ready) list.push(c.lastGiven ? 'has no homework for the next school day' : 'has never given homework here');
  if (c.support.stale) list.push(`has ${many(c.support.stale, 'support plan', 'support plans')} without a new step for a week`);
  if (c.waitingDoubts) list.push(`has ${many(c.waitingDoubts, 'answer', 'answers')} “did not understand” still waiting`);
  if (c.load.limit !== null && c.load.minutes > c.load.limit) list.push(`has more homework than the guide (${c.load.minutes} of ${c.load.limit} minutes)`);
  return list;
}

const Part = ({ name, value }) => <div className="part"><span>{name}</span><span className="bar"><i style={{ '--to': (value ?? 0) / 100 }} /></span><b>{value === null ? '–' : `${value}%`}</b></div>;

export function SchoolToday({ id, openClasses }) {
  const { data, error } = useLoad(`/admin/schools/${id}/today`);
  if (!data) return <Loading error={error} />;
  const { classes } = data;
  if (!classes.length) return <section className="card stack"><h2>No classes yet</h2><p>Add teachers and classes first. Then this page shows every morning how the school is doing.</p><button type="button" className="btn primary" onClick={openClasses}>Add classes</button></section>;
  const ready = classes.filter((c) => c.ready).length;
  const todo = classes.map((c) => ({ ...c, needs: needs(c) })).filter((c) => c.needs.length).sort((a, b) => b.needs.length - a.needs.length);
  const sum = (pick) => classes.reduce((n, c) => n + pick(c), 0);
  return (
    <>
      <section className="school-hero">
        <Ring size={150} value={(ready / classes.length) * 100} label={`${ready} of ${classes.length} classes have homework`}><b><CountUp to={ready} />/{classes.length}</b><small>classes</small></Ring>
        <div><h2>{ready === classes.length ? 'Every class is ready' : 'Classes with homework'}</h2><p>for {dayName(data.nextDue)}</p></div>
        <dl>
          <div><dt>children</dt><dd><CountUp to={sum((c) => c.students)} /></dd></div>
          <div><dt>with a registered parent</dt><dd><CountUp to={sum((c) => c.registered)} /></dd></div>
          <div><dt>open support plans</dt><dd><CountUp to={sum((c) => c.support.open)} /></dd></div>
        </dl>
      </section>
      <section className="card stack">
        <h2>What needs you</h2>
        {todo.length ? <ul className="people-links">{todo.map((c) => <li key={c.id}><Link to={`/class/${c.id}`}><b>Class {c.name}{c.teacher && `, ${c.teacher}`}</b><span>{c.needs.join('; ')}</span><Icon name="next" /></Link></li>)}</ul> : <p className="success">Nothing today. Every class is on track.</p>}
      </section>
      <section className="stack">
        <div><h2>The last 7 days</h2><p>For helping, not for ranking. A low number often means that parents are not registered yet.</p></div>
        <div className="class-grid">{classes.map((c) => (
          <article key={c.id} className="card">
            <div className="row between"><h3>Class {c.name}</h3>{c.support.open > 0 && <span className="tag">{many(c.support.open, 'plan', 'plans')} open</span>}</div>
            <Part name="Parents signed" value={c.signed} /><Part name="Done" value={c.done} /><Part name="Teacher checked" value={c.checked} />
          </article>
        ))}</div>
      </section>
    </>
  );
}
