import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { dayName } from '../lang.jsx';
import { ShareDay } from '../share.jsx';
import { ErrorNote, Field, Goal, Loading, Notebook, StaffPage, useAction, useLoad } from '../ui.jsx';
import { Icon } from '../icons.jsx';
import { CheckTab, Faces } from './CheckTab.jsx';
import { Doubts } from './Doubts.jsx';
import { GiveHomework } from './GiveHomework.jsx';
import { NoticesTab } from './NoticesTab.jsx';
import { StudentsTab } from './StudentsTab.jsx';

export function ClassPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useLoad(`/classes/${id}`);
  const tab = params.get('tab') ?? 'homework';
  if (!data) return <Loading error={error} signIn="/staff" />;
  return (
    <StaffPage
      title={`Class ${data.name}`} subtitle={data.school}
      nav={[['homework', 'Homework', 'homework'], ['check', 'Daily check', 'check'], ['messages', 'Messages', 'messages'],
        ...(data.manages ? [['students', 'Students', 'students'], ['settings', 'Settings', 'settings']] : [])]
        .map(([key, name, icon]) => ({ key, name, icon, active: tab === key, onOpen: () => setParams({ tab: key }, { replace: true }) }))}
      actions={tab === 'homework' && <Link className="btn accent" to={`/panel/${id}`}>Open class panel</Link>}
    >
      {tab === 'homework' && <HomeworkTab room={data} reloadRoom={reload} openTab={(key) => setParams({ tab: key })} />}
      {tab === 'check' && <CheckTab id={id} onChange={reload} />}
      {tab === 'messages' && <NoticesTab id={id} />}
      {tab === 'students' && data.manages && <StudentsTab id={id} />}
      {tab === 'settings' && data.manages && <><SettingsTab room={data} reload={reload} /><Screens room={data} reload={reload} /></>}
    </StaffPage>
  );
}

/** What to do now, so nobody has to look for it. */
function Today({ room, give, openTab, reload }) {
  const { toCheck } = room;
  const { busy, error, run } = useAction();
  const setFree = (free) => run(async () => { await api.put(`/classes/${room.id}/free`, { day: room.nextDue, free }); await reload(); });
  const steps = [];
  if (room.manages && !room.students) steps.push(['Add the children of this class', 'Add students', () => openTab('students')]);
  else if (room.manages && !room.registered) steps.push(['No parent has registered yet. Show the QR codes at a parents’ meeting.', 'Register parents', () => openTab('students')]);
  if (toCheck && !toCheck.open && toCheck.homework > 0 && toCheck.unsigned + toCheck.notDone > 0) {
    steps.push([`${dayName(toCheck.day)}: ${toCheck.unsigned} without a sign, ${toCheck.notDone} not done`, 'Check notebooks', () => openTab('check')]);
  }
  if (room.students > 0) steps.push(room.given || room.free ? null : [`No homework yet for ${dayName(room.nextDue)}`, 'Give homework', give, room.manages && ['None that day', () => setFree(true)]]);
  if (room.manages && room.students > 0 && !room.panels) steps.push(['The classroom screen is not connected', 'Connect a screen', () => openTab('settings')]);
  const open = steps.filter(Boolean);
  return (
    <section className={`today${open.length ? '' : ' clear'}`}>
      <Notebook mood={open.length ? 'calm' : 'happy'} />
      <div>
        <h2>{open.length ? 'To do now' : 'All done!'}</h2>
        {open.length ? <ul className="plain">{open.map(([text, name, act, other], i) => <li key={name} style={{ '--i': i }}><span>{text}</span>{other && <button type="button" className="btn quiet" disabled={busy} onClick={other[1]}>{other[0]}</button>}<button type="button" className="btn accent" onClick={act}>{name}</button></li>)}</ul>
          : !room.free && <p>Homework for {dayName(room.nextDue)} is given and the last notebooks are checked.</p>}
        {room.free && <p>You told parents there is no homework for {dayName(room.nextDue)}. {room.manages && <button type="button" className="btn quiet" disabled={busy} onClick={() => setFree(false)}>Take it back</button>}</p>}
        <ErrorNote>{error?.message}</ErrorNote>
      </div>
    </section>
  );
}

function ClassFaces({ id, openCheck }) {
  const { data } = useLoad(`/classes/${id}/check`);
  if (!data?.day || !data.students.length) return null;
  const done = data.students.filter((s) => s.status === 'done').length;
  return (
    <section className="card stack">
      <div className="row between"><div><h2>{done} of {data.students.length} children are done</h2><p>{dayName(data.day)}</p></div><button type="button" className="btn primary" onClick={openCheck}>Open the check</button></div>
      <Faces students={data.students} onOpen={openCheck} />
    </section>
  );
}

function HomeworkTab({ room, reloadRoom, openTab }) {
  const { data, error, reload } = useLoad(`/classes/${room.id}/homework`);
  const [adding, setAdding] = useState(false);
  if (!data) return <Loading error={error} />;
  const days = [...new Set(data.map((h) => h.dueOn))];
  const recent = [...new Set(data.slice(0, 30).map((h) => h.subject))];
  return (
    <div className="split">
      <section className="stack">
        <Today room={room} give={() => setAdding(true)} openTab={openTab} reload={reloadRoom} />
        <ClassFaces id={room.id} openCheck={() => openTab('check')} />
        <Doubts id={room.id} />
        <div className="row between"><h2>Last two weeks</h2><button type="button" className="btn primary" onClick={() => setAdding(true)}>Give homework</button></div>
        {!days.length && <p>No homework yet. Give the first one and parents will see it at once.</p>}
        {days.map((day) => {
          const items = data.filter((h) => h.dueOn === day);
          return (
            <div key={day} className="card">
              <div className="row between"><h3>Due {dayName(day)} {items[0].open && <span className="tag open">Parents can sign</span>}</h3>{items[0].open && <ShareDay day={day} className={room.name} items={items} />}</div>
              <ul className="ruled">
                {items.map((h) => (
                  <li key={h.id}>
                    <Link to={`/homework/${h.id}`}><b>{h.subject}</b><span>{h.title}</span></Link>
                    <span className="counts">
                      <span className="tag done">{h.counts.done} done</span>
                      {h.counts.not_done > 0 && <span className="tag not_done">{h.counts.not_done} not done</span>}
                      {h.counts.unsigned > 0 && <span className="tag unsigned">{h.counts.unsigned} not signed</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
      <aside>
        <Goal goal={room.goal} />
        <Load load={room.load} />
        {room.manages && room.students > 0 && <Link className="report-link" to={`/class/${room.id}/report`}><Icon name="report" /><span><b>Month report</b><small>Every child and every day, to print</small></span><Icon name="next" /></Link>}
        {room.manages && <div className="box">
          <h2>Who needs help</h2>
          {room.alerts.length ? (
            <ul className="people-links">{room.alerts.map((a) => <li key={a.student.id}><Link to={`/class/${room.id}/child/${a.student.id}`}><b>{a.student.name}</b><span>{a.missed} days not done this week</span><Icon name="next" /></Link></li>)}</ul>
          ) : <p>No child has 3 or more days not done in the last week.</p>}
          <Silent room={room} />
          <small>Only you see this list. It never appears on the class panel.</small>
        </div>}
      </aside>
      {adding && <GiveHomework room={room} onClose={() => setAdding(false)} subjects={room.subjects.length ? room.subjects : recent} onSaved={() => Promise.all([reload(), reloadRoom()])} />}
    </div>
  );
}

/** No sign for days is a question to the family, not a mark against the child. So it is kept apart. */
function Silent({ room }) {
  const phones = room.silent.filter((a) => a.phone);
  const others = room.silent.length - phones.length;
  if (!room.registered || !room.silent.length) return null;
  return (
    <>
      <h3>No sign from home</h3>
      {phones.length > 0 && <><p>These families have a phone here but did not sign for 3 or more days. A short call often helps.</p>
        <ul className="people-links">{phones.slice(0, 6).map((a) => <li key={a.student.id}><Link to={`/class/${room.id}/child/${a.student.id}`}><b>{a.student.name}</b><span>{a.unsigned} days without a sign</span><Icon name="next" /></Link></li>)}</ul></>}
      {others > 0 && <p>{others} {others === 1 ? 'child has' : 'children have'} no phone here and no diary sign for 3 or more days. In the daily check you can tick several diaries at once.</p>}
    </>
  );
}

/** All subjects together, so four teachers do not each give "only a little". */
function Load({ load }) {
  const { limit, minutes, unknown } = load;
  if (limit === null || (!minutes && !unknown)) return null;
  const over = minutes > limit;
  return (
    <div className="box">
      <h2>Homework load</h2>
      <p><b className="big-number">{minutes}</b> minutes this week{limit > 0 && `, guide ${limit}`}</p>
      {limit > 0 && <div className={`load${over ? ' over' : ''}`}><i style={{ '--to': Math.min(1, minutes / limit) }} /></div>}
      <p>{limit === 0 ? 'The School Bag Policy 2020 asks for no written homework in classes 1 and 2.' : over ? 'This is more than the School Bag Policy 2020 suggests for this class. Children may not finish it all.' : 'Within the School Bag Policy 2020 guide for this class.'}</p>
      {unknown > 0 && <small>{unknown} without a time, so the real load is higher.</small>}
    </div>
  );
}

function SettingsTab({ room, reload }) {
  const [activities, setActivities] = useState(room.activities.join('\n'));
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaved(false);
    run(async () => {
      await api.put(`/classes/${room.id}/settings`, {
        target: Number(form.get('target')), reward: form.get('reward'), activities: activities.split('\n').map((a) => a.trim()).filter(Boolean), panelNames: form.get('panelNames') === 'on', photos: form.get('photos') === 'on',
      });
      await reload();
      setSaved(true);
    });
  };
  return (
    <form className="narrow card" onSubmit={submit} onChange={() => setSaved(false)}>
      <Field label="Weekly class goal (% of homework done)"><input name="target" type="number" min="1" max="100" required defaultValue={room.goal.target} /></Field>
      <Field label="Reward when the class reaches it"><input name="reward" required maxLength="120" defaultValue={room.goal.reward} /></Field>
      <Field label="Fun activities, one per line" hint="The panel and the bot only pick from this list. Keep them kind: something a child can enjoy doing.">
        <textarea rows="7" value={activities} onChange={(e) => setActivities(e.target.value)} />
      </Field>
      <label className="check"><input type="checkbox" name="panelNames" defaultChecked={room.panelNames} /><span>Show names of children who have not finished on the classroom screen<small>Off: the screen and the bot say only how many. You see the names in the daily check.</small></span></label>
      <label className="check"><input type="checkbox" name="photos" defaultChecked={room.photos} /><span>Parents may add a photo of the notebook page<small>Nobody has to. Only you, and the subject teacher who gave the homework, see it, and it is deleted by itself 7 days after the homework was due. Tell the parents before you turn it on.</small></span></label>
      <ErrorNote>{error?.message}</ErrorNote>
      <div className="row"><button className="btn primary" disabled={busy}>Save</button>{saved && <span role="status">Saved</span>}</div>
    </form>
  );
}

function Screens({ room, reload }) {
  const [code, setCode] = useState('');
  const [done, setDone] = useState('');
  const { busy, error, run } = useAction();
  const connect = (e) => {
    e.preventDefault();
    run(async () => { setDone(''); await api.post(`/classes/${room.id}/panels`, { code }); setCode(''); setDone('Connected. The class panel opens on the screen in a few seconds.'); setTimeout(reload, 5000); });
  };
  const removeAll = () => run(async () => { await api.del(`/classes/${room.id}/panels`); setDone('All screens are disconnected.'); await reload(); });
  return (
    <section className="narrow card stack">
      <h2>Classroom screen</h2>
      <p>On the smart panel open <b>{window.location.host}</b> and tap <b>This is a classroom screen</b>. Type the 6 numbers it shows here. The screen then opens this class every day without a password.</p>
      <form className="row" onSubmit={connect}>
        <input className="code-input" aria-label="Code on the screen" inputMode="numeric" required maxLength="7" placeholder="123 456" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn primary" disabled={busy}>Connect a screen</button>
      </form>
      <ErrorNote>{error?.message}</ErrorNote>
      {done && <p role="status">{done}</p>}
      {room.panels > 0 && <div className="row between"><span>Connected screens: {room.panels}</span><button type="button" className="btn quiet" disabled={busy} onClick={removeAll}>Disconnect all</button></div>}
    </section>
  );
}
