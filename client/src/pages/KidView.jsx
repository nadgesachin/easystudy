import { useEffect, useRef, useState } from 'react';
import { canSpeak, hush, say } from '../bot/speech.js';
import { Confetti, CountUp } from '../fx.jsx';
import { useLang } from '../lang.jsx';
import { Kite, Sky } from '../sky.jsx';
import { Notebook } from '../ui.jsx';

const MOST = 12;

/** What the parent turns towards the child: only good news and the next small step. */
export function KidView({ child, progress: p, onClose }) {
  const { t } = useLang();
  const ref = useRef(null);
  const [talking, setTalking] = useState(false);
  const first = child.name.split(' ')[0];
  const left = child.days.flatMap((d) => d.items).filter((i) => i.answer !== 'self' && i.answer !== 'helped').length;
  const words = p.streak >= 2
    ? t(`वाह ${first}! ${p.streak} दिन से लगातार होमवर्क पूरा!`, `Wow ${first}! ${p.streak} homework days in a row!`)
    : p.stars > 0 ? t(`${first}, तुम्हारी ${p.stars} पतंगें उड़ रही हैं!`, `${first}, ${p.stars} of your kites are flying!`)
      : t(`${first}, चलो आज पहली पतंग उड़ाते हैं!`, `${first}, let’s fly the first kite today!`);
  const next = left ? t(`आज ${left} काम बाकी हैं। शुरू करें?`, left === 1 ? 'One task is left today. Shall we start?' : `${left} tasks are left today. Shall we start?`) : t('आज का सब काम पूरा। खेलने का समय!', 'All done for today. Time to play!');
  useEffect(() => { ref.current.showModal(); return hush; }, []);
  const speak = async () => {
    setTalking(true);
    await say(`${words} ${next}`, { rate: 0.95, pitch: 1.25 });
    setTalking(false);
  };
  return (
    <dialog ref={ref} className="kid" onClose={onClose} aria-label={words}>
      <Sky />
      {(p.streak >= 2 || !left) && <Confetti />}
      <button type="button" className="btn ghost-light" onClick={() => ref.current.close()}>{t('बंद करें', 'Close')}</button>
      <h1>{words}</h1>
      <div className="kid-stage">
        <ul className="kid-kites" aria-hidden="true">{Array.from({ length: Math.min(MOST, p.stars) }, (_, i) => <li key={i} style={{ '--i': i }}><Kite n={i} /></li>)}</ul>
        <Notebook talking={talking} />
        <p className="kid-count"><b><CountUp to={p.stars} /></b><span>{t('पतंगें', p.stars === 1 ? 'kite' : 'kites')}</span></p>
      </div>
      <p className="next-step">{next}</p>
      {canSpeak && <button type="button" className="btn accent big" onClick={speak}>{t('कॉपी भाई से सुनो', 'Hear Copy Bhai')}</button>}
    </dialog>
  );
}
