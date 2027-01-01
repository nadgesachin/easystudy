import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { findChild, understand } from '../bot/commands.js';
import { gradeOf, mark, newMatch, nextRound } from '../bot/games.js';
import { GameMenu, GameScene, TEAMS } from '../bot/GameScene.jsx';
import { line } from '../bot/lines.js';
import { canListen, hush, listen, say, useVoices, useVoiceSettings } from '../bot/speech.js';
import { spokenIn } from '../bot/voices.js';
import { LANGUAGES, VoiceDialog } from '../bot/VoiceDialog.jsx';
import { Confetti, CountUp, SubjectIcon, subjectLook } from '../fx.jsx';
import { dayName } from '../lang.jsx';
import { Kite, Sky } from '../sky.jsx';
import { Dialog, ErrorNote, Goal, Loading, Notebook, useAction, useLoad } from '../ui.jsx';

const HISTORY = 6;
const SPEED_STEPS = ['slow', 'normal', 'fast'];

const doubtText = (d) => `${d.subject}, ${d.questions.length ? `question ${d.questions.join(', ')}` : d.title}`;

/** device: a connected classroom screen. It has no way out to the teacher's pages. */
export function Panel({ device = null }) {
  const params = useParams();
  const id = device ?? params.id;
  // The screen is in English. The bot's voice is chosen on the panel.
  const [settings, setSettings] = useVoiceSettings();
  const voices = useVoices();
  const voice = settings.lang;
  const spoken = spokenIn(voice, voices);
  const hasVoice = !voices.known || voices[voice].length > 0;
  const [tuning, setTuning] = useState(false);
  const [day, setDay] = useState(null);
  const { data, error, reload } = useLoad(`/classes/${id}/panel${day ? `?day=${day}` : ''}`);
  const [scene, setScene] = useState('kites'); // kites, question, rest or game
  const [match, setMatch] = useState(null); // the class game that is on; null shows the list of games
  const [party, setParty] = useState(0);
  const [lucky, setLucky] = useState(false);
  const [activity, setActivity] = useState(null);
  const [said, setSaid] = useState(null);
  const [talking, setTalking] = useState(false);
  const [ear, setEar] = useState(null);
  const [text, setText] = useState('');
  const history = useRef([]);
  const given = useRef(new Set());
  const asked = useRef(new Set()); // riddles and sums this class already had
  const greet = useRef(false); // asked in words to change the voice, so the new voice answers
  const again = useRef(null); // the last words, for "say that again"
  const topic = useRef(null); // the last command, for "one more"
  const action = useAction();

  const quiet = () => { hush(); setTalking(false); };

  // Keep the list fresh while it hangs on the wall.
  useEffect(() => {
    const timer = setInterval(reload, 20000);
    return () => clearInterval(timer);
  }, [reload]);
  useEffect(() => hush, []);
  // The screen of a panel or tablet must not go dark in the middle of the lesson.
  useEffect(() => {
    let lock = null;
    const hold = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* low battery, or not allowed */ } };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { document.removeEventListener('visibilitychange', hold); lock?.release(); };
  }, []);
  useEffect(() => () => ear?.stop(), [ear]);
  // A new day or voice starts clean.
  useEffect(() => {
    quiet(); setSaid(null); setScene('kites'); setMatch(null); given.current.clear(); again.current = null; topic.current = null;
    if (greet.current) { greet.current = false; const words = line(`voice_${voice}`); setSaid(words.en); say(words[spoken]); }
  }, [data?.day, voice]);

  if (!data) return <Loading error={error} signIn={device ? '/panel' : '/staff'} />;
  if (!data.day) return <div className="panel"><Sky /><main className="center light"><Notebook /><h1>No homework yet</h1>{!device && <Link className="btn accent big" to={`/class/${id}`}>Give homework</Link>}</main></div>;

  const done = data.students.filter((s) => s.status === 'done');
  // Without names (the usual setting) these lists stay empty and only the counts are known here.
  const rest = data.students.filter((s) => s.status === 'not_done');
  // Nobody signed at home. That says nothing about the child's work, so it is never called "not done".
  const unsigned = data.students.filter((s) => s.status === 'unsigned');
  const { counts } = data;
  const allDone = !counts.not_done && !counts.unsigned;
  const counted = counts.done + counts.not_done + counts.unsigned;
  const doubts = data.open ? [] : data.doubts;
  const namesOf = (list) => list.map((s) => s.name).join(', ');

  const speak = async (words, show = words) => {
    again.current = [words, show];
    setSaid(show);
    setTalking(true);
    const finished = await say(words);
    if (finished) setTalking(false);
    return finished;
  };
  // The names are already on the screen, so the bubble shows "…" where the voice reads them.
  const tell = (name, { names, ...values } = {}) => {
    const words = line(name, { ...values, names: '{names}' });
    const show = names?.length > 60 ? words.en.replace('{names}', '…').replace('….', '…') : words.en.replace('{names}', names);
    return speak(words[spoken].replace('{names}', names), show);
  };

  const readDone = () => {
    if (data.open) return tell('open');
    setScene('kites');
    if (!done.length) return tell('none');
    if (allDone) return tell('allDone');
    return tell('done', { n: done.length, names: namesOf(done) });
  };
  const readRest = async () => {
    if (data.open) return tell('open');
    if (allDone) return tell('allDone');
    setScene('rest');
    if (!data.names) {
      if (counts.not_done && !await tell('restCount', { n: counts.not_done })) return undefined;
      return counts.unsigned ? tell('unsignedCount', { n: counts.unsigned }) : undefined;
    }
    if (rest.length && !await tell('rest', { names: namesOf(rest) })) return undefined;
    return unsigned.length ? tell('unsigned', { names: namesOf(unsigned) }) : undefined;
  };
  const askNotebook = (student) => tell('notebook', { name: student.name.split(' ')[0] });
  /** Without a child it is a mission for the whole class. */
  const giveActivity = (student = null) => {
    const others = data.activities.filter((a) => a !== activity?.text);
    const from = others.length ? others : data.activities;
    const text = from[Math.floor(Math.random() * from.length)];
    if (!student) { setActivity({ student, text }); return tell('mission', { activity: text }); }
    given.current.add(student.id);
    setActivity({ student, text });
    return tell('activity', { name: student.name.split(' ')[0], activity: text });
  };
  const praise = (student) => { setParty((n) => n + 1); return tell('praise', { name: student.name.split(' ')[0] }); };
  const showKites = () => { setScene('kites'); return tell('kites', { n: done.length }); };
  const showQuestion = () => {
    if (data.open) return tell('open');
    if (!doubts.length) return tell('noQuestion');
    setScene('question');
    return tell('question', { work: doubts.slice(0, 2).map(doubtText).join('. ') });
  };
  // Without names, an answer to a roll number would tell the class who has not finished. So every number gets the same one.
  const praiseFor = ({ rollNo, words, all, someone }) => {
    // The sky names the children who finished, so a name from there tells nothing new. For any other name the answer is the same.
    const child = !rollNo && findChild(data.names ? data.students : done, words);
    if (child) return praise(child);
    if (someone) return tell('tapKite');
    if (all) { setParty((n) => n + 1); return tell('praiseAll'); }
    if (rollNo && !data.names) return tell('notHere');
    if (!rollNo) return done.length ? praise(done[Math.floor(Math.random() * done.length)]) : tell('none');
    const student = data.students.find((s) => s.rollNo === rollNo);
    return student ? praise(student) : tell('noRoll');
  };
  const activityFor = ({ rollNo, words, all }) => {
    if (!data.names || all) return giveActivity();
    const named = !rollNo && findChild(data.students, words);
    if (named) return named.status === 'unsigned' ? askNotebook(named) : giveActivity(named);
    if (rollNo) {
      const student = data.students.find((s) => s.rollNo === rollNo);
      if (!student) return tell('noRoll');
      return student.status === 'unsigned' ? askNotebook(student) : giveActivity(student);
    }
    if (data.open) return tell('open');
    if (!rest.length) return tell(allDone ? 'allDone' : 'unsigned', { names: namesOf(unsigned) });
    return giveActivity(rest.find((s) => !given.current.has(s.id)) ?? rest[0]);
  };
  const openLucky = () => action.run(async () => {
    if (data.open) { tell('luckyOpen'); return; }
    const picks = data.lucky ?? await api.post(`/classes/${id}/lucky`, { day: data.day });
    if (!data.lucky) await reload();
    setLucky(true);
    tell('lucky', { names: namesOf(picks) });
  });
  const count = () => (data.open ? tell('open') : tell('count', { n: counts.done, total: counted, left: counts.not_done, unsigned: counts.unsigned }));
  const speakIn = (next) => {
    if (voices.known && !voices[next].length) return tell(`missing_${next}`);
    if (next === voice) return tell(`voice_${voice}`);
    greet.current = true;
    return setSettings({ lang: next });
  };
  const speed = (step) => {
    const next = SPEED_STEPS[SPEED_STEPS.indexOf(settings.speed) + step];
    if (!next) return tell(step < 0 ? 'slowest' : 'fastest');
    setSettings({ speed: next });
    return tell(step < 0 ? 'slower' : 'faster');
  };
  const goTo = (d) => (d ? setDay(d) : tell('noDay'));

  const chat = (words) => action.run(async () => {
    if (!data.chat) { tell('chatOff'); return; }
    setSaid('Thinking…');
    try {
      const { reply } = await api.post(`/classes/${id}/chat`, { text: words, day: data.day, history: history.current });
      history.current = [...history.current, { from: 'teacher', text: words }, { from: 'bot', text: reply }].slice(-HISTORY);
      speak(reply);
    } catch (e) {
      if (e.status === 401) throw e;
      tell('chatDown');
    }
  });

  // The class games. Two teams take turns, and what the bot says is also what the class reads.
  const play = { lang: spoken, grade: gradeOf(data.className), used: asked.current };
  const both = (team, { say, answer }) => ({ teamHi: TEAMS[team].hi, teamEn: TEAMS[team].en, askHi: say.hi, askEn: say.en, answerHi: answer.hi, answerEn: answer.en });
  const askTeam = (next) => { setScene('game'); setMatch(next); return tell('turn', both(next.turn, next.round)); };
  const openGames = () => { setMatch(null); setScene('game'); return tell('games'); };
  const startGame = (game) => askTeam(newMatch(game, play));
  const nextQuestion = () => askTeam(nextRound(match, play));
  const giveHint = () => {
    if (match.result !== null || !match.round.hint) return tell('noHint');
    setMatch({ ...match, hinted: true });
    return tell('hint', { hintHi: match.round.hint.hi, hintEn: match.round.hint.en });
  };
  const markTeam = (right, picked) => {
    if (match.result !== null) return undefined;
    const next = mark(match, right, picked);
    setMatch(next);
    if (right) setParty((n) => n + 1);
    const word = match.round.letter ? 'Word' : '';
    return tell(next.winner !== null ? 'wins' : `${right ? 'right' : 'wrong'}${word}`, both(match.turn, match.round));
  };

  /** "One more" goes on with what the bot did last. */
  const more = (words) => {
    if (topic.current === 'chat' && data.chat) return chat(words);
    if (topic.current === 'activity') return giveActivity(activity?.student);
    return topic.current === 'praise' ? praiseFor({}) : tell('joke');
  };

  const ask = (words) => {
    const command = understand(words);
    const game = scene === 'game' ? match : null;
    if (game) {
      // A number that is said or typed answers the sum.
      const number = game.round.options && game.result === null && words.trim().match(/^\p{Nd}+$/u)?.[0].replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966);
      if (number) return markTeam(Number(number) === game.round.right, Number(number));
      if (['more', 'next'].includes(command.type)) return nextQuestion();
      if (['right', 'wrong', 'answer'].includes(command.type)) return markTeam(command.type === 'right');
      if (command.type === 'hint') return giveHint();
    }
    if (!['more', 'repeat', 'stop'].includes(command.type)) topic.current = command.type;
    switch (command.type) {
      case 'more': return more(words);
      case 'repeat': return again.current ? speak(...again.current) : tell('help');
      case 'count': return count();
      case 'hindi': return speakIn('hi');
      case 'english': return speakIn('en');
      case 'slower': return speed(-1);
      case 'faster': return speed(1);
      case 'louder': case 'thanks': case 'who': case 'how': case 'help': case 'bye': return tell(command.type);
      case 'games': return openGames();
      case 'riddle': case 'tables': case 'letters': return startGame(command.type);
      case 'stop': return quiet();
      case 'hello': return tell('hello');
      case 'done': return readDone();
      case 'rest': return readRest();
      case 'hideRest': return setScene('kites');
      case 'kites': return showKites();
      case 'question': return showQuestion();
      case 'lucky': return openLucky();
      case 'activity': return activityFor(command);
      case 'praise': return praiseFor(command);
      case 'homework': return tell('homework', { work: data.homework.map((h) => `${h.subject}, ${h.title}`).join('. ') });
      case 'goal': return tell('goal', data.goal);
      case 'previous': return goTo(data.previousDay);
      case 'next': return goTo(data.nextDay);
      case 'joke': return tell('joke');
      default: return chat(words);
    }
  };
  const send = (event) => {
    event.preventDefault();
    const words = text.trim();
    if (!words) return;
    setText('');
    ask(words);
  };
  const hear = async () => {
    if (ear) { ear.stop(); return; }
    quiet();
    setSaid('I am listening…');
    let words = '';
    try {
      const listening = listen(voice);
      setEar(listening);
      words = await listening.heard;
      setSaid(words ? `“${words}”` : 'I did not hear anything. Please try again.');
    } catch {
      setSaid('The microphone is not working. Check its permission, or type.');
    } finally {
      setEar(null);
    }
    if (words) ask(words);
  };

  let greeting;
  if (data.open) greeting = 'Sign-off is still open. The list is final in the morning.';
  else if (allDone) greeting = 'Amazing! Everyone finished.';
  else if (done.length >= counts.not_done) greeting = `Well done! ${done.length} children finished their homework.`;
  else greeting = 'Let’s do better tomorrow!';

  return (
    <div className="panel">
      <Sky />
      <header className="panel-top">
        {device ? <span className="brand"><b>easyStudy</b></span> : <Link to={`/class/${id}`} className="brand">← <b>easyStudy</b></Link>}
        <h1>Class {data.className}</h1>
        <p>{dayName(data.day)}</p>
        <div className="row">
          <button type="button" className="btn ghost-light" disabled={!data.previousDay} onClick={() => goTo(data.previousDay)}>← Previous day</button>
          <button type="button" className="btn ghost-light" disabled={!data.nextDay} onClick={() => goTo(data.nextDay)}>Next day →</button>
          <button type="button" className="btn ghost-light" onClick={() => { quiet(); setTuning(true); }}>Bot voice: {LANGUAGES[voice]}</button>
        </div>
      </header>
      <main>
          <ErrorNote>{action.error && (action.error.code === 'no_one' ? 'No one has finished yet' : action.error.message)}</ErrorNote>
          <div className="scene" key={scene + data.day}>
            {scene === 'kites' && (
              <ul className="kite-sky" style={{ '--columns': Math.max(4, Math.ceil(done.length / Math.max(1, Math.round(Math.sqrt(done.length / 4.3))))) }}>{done.map((s, i) => (
                <li key={s.id} style={{ '--i': i }}><button type="button" onClick={() => praise(s)}><Kite n={i} /><b>{s.name.split(' ')[0]}</b></button></li>
              ))}</ul>
            )}
            {scene === 'game' && !match && <GameMenu onPick={startGame} />}
            {scene === 'game' && match && <GameScene match={match} lang={spoken} onHint={giveHint} onMark={markTeam} onNext={nextQuestion} onMenu={openGames} />}
            {scene === 'question' && (
              <section>
                <h2>Let’s solve it together</h2>
                <ul className="hard">{doubts.map((d, i) => (
                  <li key={d.id} className={subjectLook(d.subject).tone} style={{ '--i': i }}>
                    <span className="book"><SubjectIcon name={d.subject} /></span>
                    <div><b>{d.subject}{d.questions.length > 0 && `: question ${d.questions.join(', ')}`}</b><p>{d.title}</p></div>
                  </li>
                ))}</ul>
                <p>Being stuck is fine. Who can show the first step?</p>
              </section>
            )}
            {scene === 'rest' && !data.names && (
              <section className="ground">
                {counts.not_done > 0 && <><h2>Still on the ground <b>{counts.not_done}</b></h2>
                  <ul aria-hidden="true">{Array.from({ length: Math.min(counts.not_done, 24) }, (_, i) => <li key={i} style={{ '--i': i }}><Kite n={i} pale tail={false} /></li>)}</ul>
                  <p>Finish it today and show your teacher. Then your kite goes up too.</p></>}
                {counts.unsigned > 0 && <><h2>Sign missing <b>{counts.unsigned}</b></h2><p>The homework may be done. Show your notebook to your teacher.</p></>}
                <button type="button" className="btn accent big" onClick={() => giveActivity()}>A mission for the class</button>
              </section>
            )}
            {scene === 'rest' && rest.length > 0 && (
              <section>
                <h2>Still to finish <b>{rest.length}</b></h2>
                <ul className="names">{rest.map((s, i) => (
                  <li key={s.id} className={s.status} style={{ '--i': i }}><button type="button" onClick={() => giveActivity(s)}><i>{s.rollNo}</i>{s.name}</button></li>
                ))}</ul>
                <p>Tap a name for a fun activity</p>
              </section>
            )}
            {scene === 'rest' && unsigned.length > 0 && (
              <section>
                <h2>Sign missing <b>{unsigned.length}</b></h2>
                <ul className="names">{unsigned.map((s, i) => <li key={s.id} className="unsigned" style={{ '--i': i }}><button type="button" onClick={() => askNotebook(s)}><i>{s.rollNo}</i>{s.name}</button></li>)}</ul>
                <p>The homework may be done. Show your notebook to your teacher.</p>
              </section>
            )}
          </div>
          {(party > 0 || (allDone && !data.open)) && <Confetti key={party} pieces={60} />}
      </main>
      <footer className="dock">
        <div className="bot">
          <Notebook mood={done.length >= counts.not_done ? 'happy' : 'calm'} talking={talking} />
          <p className="bubble" role="status" key={said ?? greeting}>{said ?? greeting}</p>
        </div>
        <div className="flying"><b><CountUp to={done.length} /></b><span>of {counted} kites<br />are flying</span></div>
        <div className="controls">
            <div className="panel-actions">
              {talking ? <button type="button" className="btn light big" onClick={quiet}>Stop</button> : <button type="button" className="btn primary big" onClick={readDone}>Read the list</button>}
              {scene !== 'kites' && <button type="button" className="btn light big" onClick={showKites}>Kites</button>}
              {doubts.length > 0 && scene !== 'question' && <button type="button" className="btn light big" onClick={showQuestion}>Stuck questions</button>}
              {!data.open && !allDone && scene !== 'rest' && <button type="button" className="btn light big" onClick={readRest}>Still to finish</button>}
              <button type="button" className="btn accent big" disabled={data.open || action.busy} onClick={openLucky}>Lucky check</button>
              {scene !== 'game' && <button type="button" className="btn light big" onClick={openGames}>Games</button>}
              <button type="button" className="btn light big" onClick={() => { topic.current = 'joke'; tell('joke'); }}>Joke</button>
            </div>
            <form className="ask" onSubmit={send}>
              {canListen && <button type="button" className={`btn big ${ear ? 'danger' : 'accent'}`} onClick={hear}>{ear ? 'Stop' : 'Speak'}</button>}
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Ask Copy Bhai" placeholder="Ask Copy Bhai: who did the homework?" />
              <button type="submit" className="btn light big" disabled={action.busy || !text.trim()}>Ask</button>
              {canListen && <small className="light-note">To understand speech, the browser may send the sound to its maker’s servers.</small>}
            </form>
            {(!hasVoice || voices.trouble) && (
              <button type="button" className="voice-note" onClick={() => { quiet(); setTuning(true); }}>
                {hasVoice ? 'The bot could not speak just now.' : `This panel has no ${LANGUAGES[voice]} voice, so the bot ${spoken === voice ? 'only writes' : `speaks ${LANGUAGES[spoken]}`}.`} <b>See what to do</b>
              </button>
            )}
        </div>
        <Goal goal={data.goal} />
      </footer>

      {lucky && data.lucky && (
        <Dialog wide title="Today’s lucky names! Show your notebooks" onClose={() => setLucky(false)}>
          <div className="lucky">{data.lucky.map((s, i) => (
            <div key={s.id} className={s.result ?? ''} style={{ '--i': i }}>
              <i>{s.rollNo}</i><strong>{s.name}</strong>
              {[['passed', 'Notebook is fine'], ...(data.names ? [['failed', 'Homework missing']] : [])].map(([result, name]) => (
                <button type="button" key={result} className="btn outline" aria-pressed={s.result === result} disabled={action.busy}
                  onClick={() => action.run(async () => { await api.put(`/classes/${id}/lucky/${s.id}`, { day: data.day, result }); await reload(); })}>{name}</button>
              ))}
            </div>
          ))}</div>
          {!data.names && <p>Something missing? The teacher marks it on their own phone, not here.</p>}
          <ErrorNote>{action.error?.message}</ErrorNote>
        </Dialog>
      )}
      {tuning && <VoiceDialog settings={settings} change={setSettings} voices={voices} onTry={() => tell('tryVoice')} onClose={() => { quiet(); setTuning(false); }} />}
      {activity && (
        <Dialog wide title={activity.student?.name ?? 'A mission for the class'} onClose={() => { quiet(); setActivity(null); }}>
          <p className="activity">{activity.text}</p>
          <button type="button" className="btn outline big" onClick={() => giveActivity(activity.student)}>Change activity</button>
        </Dialog>
      )}
    </div>
  );
}
