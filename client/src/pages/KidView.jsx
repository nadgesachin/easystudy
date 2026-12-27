import { useEffect, useRef, useState } from 'react';
import { canSpeak, hush, say } from '../bot/speech.js';
import { Confetti, CountUp } from '../fx.jsx';
import { useLang } from '../lang.jsx';
import { Notebook } from '../ui.jsx';

/** What the parent turns towards the child: only good news and the next small step. */
export function KidView({ child, progress: p, onClose }) {
  const { t } = useLang();
  const ref = useRef(null);
  const [talking, setTalking] = useState(false);
  const first = child.name.split(' ')[0];
  const left = child.days.flatMap((d) => d.items).filter((i) => i.answer !== 'self' && i.answer !== 'helped').length;
  const words = p.streak >= 2
    ? t(`वाह ${first}! ${p.streak} दिन से लगातार होमवर्क पूरा!`, `Wow ${first}! ${p.streak} homework days in a row!`)
    : p.stars > 0 ? t(`${first}, तुम्हारे पास ${p.stars} स्टार हैं!`, `${first}, you have ${p.stars} stars!`)
      : t(`${first}, चलो आज पहला स्टार जीतते हैं!`, `${first}, let’s win the first star today!`);
  const next = left ? t(`आज ${left} काम बाकी हैं। शुरू करें?`, left === 1 ? 'One task is left today. Shall we start?' : `${left} tasks are left today. Shall we start?`) : t('आज का सब काम पूरा। खेलने का समय!', 'All done for today. Time to play!');
  useEffect(() => { ref.current.showModal(); return hush; }, []);
  const speak = async () => {
    setTalking(true);
    await say(`${words} ${next}`, { rate: 0.95, pitch: 1.25 });
    setTalking(false);
  };
  return (
    <dialog ref={ref} className="kid" onClose={onClose} aria-label={words}>
      {(p.streak >= 2 || !left) && <Confetti />}
      <button type="button" className="btn ghost-light" onClick={() => ref.current.close()}>{t('बंद करें', 'Close')}</button>
      <h1>{words}</h1>
      <div className="kid-stage"><Notebook talking={talking} /><p className="big-star" aria-hidden="true"><b><CountUp to={p.stars} /></b></p></div>
      <ol className="chain" aria-label={t('पिछले दिन', 'The last days')}>{p.days.slice(-7).map((d, i) => <li key={d.dueOn} className={d.status === 'done' ? 'on' : ''} style={{ '--i': i }}><span className="sr">{d.status === 'done' ? t('किया', 'Done') : t('बाकी', 'Open')}</span></li>)}</ol>
      <p className="next-step">{next}</p>
      {canSpeak && <button type="button" className="btn accent big" onClick={speak}>{t('कॉपी भाई से सुनो', 'Hear Copy Bhai')}</button>}
    </dialog>
  );
}
