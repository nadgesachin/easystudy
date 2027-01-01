import { Kite } from '../sky.jsx';
import { GAMES, WIN } from './games.js';

/** n: the colours of the kite */
export const TEAMS = [{ en: 'Red', hi: 'लाल', n: 5 }, { en: 'Purple', hi: 'बैंगनी', n: 2 }];

const ABOUT = {
  riddle: ['?', 'Copy Bhai asks, the team guesses'],
  tables: ['7×8', 'Sums and tables for this class'],
  letters: ['अ A', 'A letter, then a word or a song'],
};

export function GameMenu({ onPick }) {
  return (
    <section className="games">
      <h2>Which game shall we play?</h2>
      <ul>{Object.entries(GAMES).map(([game, name], i) => (
        <li key={game} style={{ '--i': i }}><button type="button" className={game} onClick={() => onPick(game)}><i aria-hidden="true">{ABOUT[game][0]}</i><b>{name}</b><span>{ABOUT[game][1]}</span></button></li>
      ))}</ul>
      <p>Two teams take turns. The first with {WIN} points wins.</p>
    </section>
  );
}

function Team({ team, points, active, note }) {
  return (
    <div className={`team${active ? ' active' : ''}`} style={{ '--points': points / WIN }}>
      <span className="climb"><Kite n={team.n} tail={false} /></span>
      <div><b>{team.en} team</b><span>{note}</span></div>
      <strong aria-label={`${points} of ${WIN} points`}>{points}</strong>
    </div>
  );
}

/** lang: what the bot speaks, so the class reads the same words it hears. */
export function GameScene({ match, lang, onHint, onMark, onNext, onMenu }) {
  const { round, result, winner } = match;
  const over = result !== null;
  const teamNote = (i) => {
    if (winner !== null) return winner === i ? 'Winner!' : 'Well played!';
    if (match.turn !== i) return over ? 'Next turn' : 'Get ready';
    return over ? (result ? '+1 point' : 'Good try') : 'Your turn';
  };
  return (
    <section className="game">
      <div className="teams">{TEAMS.map((team, i) => <Team key={team.en} team={team} points={match.points[i]} active={over ? winner === i : match.turn === i} note={teamNote(i)} />)}</div>
      <div className="ask-card" key={round.say.en}>
        {round.letter && <i className="letter" lang={lang}>{round.letter}</i>}
        <h2 lang={lang} className={round.options ? 'sum' : ''}>{round.show}</h2>
        {match.hinted && round.hint && !over && <p className="hint" lang={lang}>{round.hint[lang]}</p>}
        {round.options && (
          <div className="options">{round.options.map((n) => (
            <button type="button" key={n} disabled={over} className={over ? (n === round.right ? 'right' : n === match.picked ? 'wrong' : '') : ''} onClick={() => onMark(n === round.right, n)}>{n}</button>
          ))}</div>
        )}
        {over && !round.options && <p className="answer">{round.letter ? 'For example: ' : 'Answer: '}<b lang={lang}>{round.answer[lang]}</b></p>}
        {winner !== null && <p className="winner">The {TEAMS[winner].en} team wins!</p>}
      </div>
      <div className="row">
        {!over && !round.options && <button type="button" className="btn primary big" onClick={() => onMark(true)}>Correct! 1 point</button>}
        {!over && round.hint && !match.hinted && <button type="button" className="btn accent big" onClick={onHint}>Hint</button>}
        {!over && <button type="button" className="btn outline big" onClick={() => onMark(false)}>Show the answer</button>}
        {over && <button type="button" className="btn primary big" onClick={onNext}>{winner === null ? 'Next question' : 'Play again'}</button>}
        <button type="button" className="btn outline big" onClick={onMenu}>Other games</button>
      </div>
    </section>
  );
}
