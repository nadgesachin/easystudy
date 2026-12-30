import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { dayName } from '../lang.jsx';
import { MonthHead } from '../month.jsx';
import { Loading, Stat, StaffPage, useLoad } from '../ui.jsx';

const CELL = {
  done: ['✓', 'done'], not_done: ['!', 'not done'], unsigned: ['?', 'no sign'],
  absent: ['A', 'absent'], ill: ['I', 'ill'], excused: ['–', 'excused'],
};

/** The class register of one month: every child, every homework day. For the class teacher and the admins. */
export function ClassReport() {
  const { id } = useParams();
  const [asked, setMonth] = useState(null);
  const { data, error } = useLoad(`/classes/${id}/report${asked ? `?month=${asked}` : ''}`);
  if (!data) return <Loading error={error} signIn="/staff" />;
  const month = asked ?? data.month;
  // The last month stays loaded while the next one comes. It must never stand under the wrong heading.
  const ready = data.month === month;
  const sum = (key) => data.students.reduce((n, s) => n + s[key], 0);
  const known = sum('done') + sum('notDone');
  const signs = known + sum('unsigned');
  return (
    <StaffPage title={`Class ${data.className}, month report`} subtitle={data.school} back={`/class/${id}`}>
      <section className="card stack report register">
        <MonthHead month={month} setMonth={setMonth} max={data.today.slice(0, 7)} ready={ready} />
        {!ready ? <Loading error={error} /> : !data.days.length || !data.students.length ? <p>{data.students.length ? 'No homework day of this month is finished yet.' : 'This class has no children yet.'}</p> : (
          <>
            <div className="stats">
              <Stat value={data.days.length} label={data.days.length === 1 ? 'homework day' : 'homework days'} />
              <Stat value={known ? `${Math.round((sum('done') / known) * 100)}%` : '–'} label="of the signed days fully done" />
              <Stat value={signs ? `${Math.round((known / signs) * 100)}%` : '–'} label="of the days have a sign" />
              <Stat value={sum('stuck')} label="times “did not understand”" />
            </div>
            <div className="scroll" tabIndex="0" role="region" aria-label="Register of the month"><table>
              <thead><tr><th>Child</th><th className="num">Done</th><th className="num">Not done</th><th className="num">No sign</th><th className="num">Away</th>{data.days.map((d) => <th key={d} className="day" title={dayName(d)}>{Number(d.slice(8))}</th>)}</tr></thead>
              <tbody>{data.students.map((s) => (
                <tr key={s.id}>
                  <th scope="row"><Link to={`/class/${id}/child/${s.id}`}>{s.rollNo}.{'\u00a0'}{s.name}</Link></th>
                  <td className="num"><b>{s.done}</b></td><td className="num">{s.notDone || ''}</td><td className="num">{s.unsigned || ''}</td><td className="num">{s.away || ''}</td>
                  {s.days.map((status, i) => <td key={data.days[i]} className="day">{status && <i className={status} title={`${dayName(data.days[i])}: ${CELL[status][1]}`}><span aria-hidden="true">{CELL[status][0]}</span><span className="sr">{CELL[status][1]}</span></i>}</td>)}
                </tr>
              ))}</tbody>
            </table></div>
            <ul className="register-key">{Object.entries(CELL).map(([status, [sign, name]]) => <li key={status}><i className={status} aria-hidden="true">{sign}</i>{name}</li>)}</ul>
            <h3>Subjects</h3>
            <ul className="register-subjects">{data.subjects.map((s) => <li key={s.subject}><b>{s.subject}</b><span>{s.done === null ? 'No signs yet' : `${s.done}% done`}{s.stuck > 0 && `, ${s.stuck} times not understood`}</span></li>)}</ul>
            <small>A day counts as done when every subject was done. “No sign” says nothing about the child’s work, and “Away” (absent, ill or excused) never counts against a child. This list is for talking with one family at a time, not for the wall.</small>
          </>
        )}
      </section>
    </StaffPage>
  );
}
