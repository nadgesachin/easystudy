import { Icon } from './icons.jsx';
import { dayName } from './lang.jsx';

/** For the class's own WhatsApp group: what the homework is and where to sign. Never a child's name. Parents read it, so it is in both languages. */
export const dayText = ({ day, className, items, link }) => [
  `*Class ${className}: homework for ${dayName(day)}*`,
  ...items.map((i) => `• ${i.subject}: ${i.title}`),
  '',
  'घर पर देखकर साइन कर दें। Please look at it and sign here:',
  link,
].join('\n');

export function ShareDay({ day, className, items, big = false }) {
  const text = dayText({ day, className, items, link: `${window.location.origin}/parent` });
  return <a className={`btn ${big ? 'primary' : 'outline small'}`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Icon name="share" />Send on WhatsApp</a>;
}
