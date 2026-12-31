import { Dialog } from '../ui.jsx';

export const LANGUAGES = { hi: 'Hindi', en: 'English' };
const SPEED_NAMES = { slow: 'Slow', normal: 'Normal', fast: 'Fast' };
const SHOWN = 8;

function Choice({ title, options, value, onPick }) {
  return (
    <div role="group" aria-label={title}>
      <b>{title}</b>
      <div className="row">{Object.entries(options).map(([key, name]) => (
        <button type="button" key={key} className="btn outline big" aria-pressed={key === value} onClick={() => onPick(key)}>{name}</button>
      ))}</div>
    </div>
  );
}

/** How the bot sounds on this device, and what to do when it stays silent. */
export function VoiceDialog({ settings, change, voices, onTry, onClose }) {
  const { lang, speed } = settings;
  const own = voices[lang];
  // A list of forty voices helps nobody. The best ones come first, and the chosen one is always there.
  const shown = own.filter((v, i) => i < SHOWN || v.voiceURI === settings[lang]);
  const missing = voices.known && !own.length;
  const none = missing && !voices.hi.length && !voices.en.length;
  let problem = null;
  if (none) problem = 'This browser gives the bot no voices at all. Open the panel in Chrome, or add a voice as shown below.';
  else if (missing) problem = `There is no ${LANGUAGES[lang]} voice on this device. Until you add one, the bot speaks ${LANGUAGES[lang === 'hi' ? 'en' : 'hi']}.`;
  else if (voices.trouble) problem = 'The bot could not speak just now. Check the internet, or pick another voice, and try again.';
  return (
    <Dialog title="Bot voice" onClose={onClose}>
      <div className="voice-set">
        <Choice title="Language" options={LANGUAGES} value={lang} onPick={(next) => change({ lang: next })} />
        <Choice title="Speed" options={SPEED_NAMES} value={speed} onPick={(next) => change({ speed: next })} />
        {own.length > 1 && (
          <label><b>Voice</b>
            <select value={shown.some((v) => v.voiceURI === settings[lang]) ? settings[lang] : ''} onChange={(e) => change({ [lang]: e.target.value || null })}>
              <option value="">Best one for this device</option>
              {shown.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}{v.localService ? '' : ' (needs internet)'}</option>)}
            </select>
          </label>
        )}
        {problem && <p className="problem" role="status">{problem}</p>}
        <button type="button" className="btn primary big" onClick={onTry}>Try the voice</button>
        <details open={missing}>
          <summary>No sound, or the wrong language?</summary>
          <ul>
            <li>Turn up the volume of the panel first.</li>
            <li><b>Android panel:</b> open Settings, search for “text-to-speech”, choose Google’s speech service, then “Install voice data”, and download {LANGUAGES[lang]}.</li>
            <li><b>Windows panel (OPS):</b> Microsoft Edge has good Hindi and English voices of its own when the internet is on. Open the panel there.</li>
          </ul>
          <p>After adding a voice, close the browser and open the panel again. The names in the settings can differ a little.</p>
        </details>
      </div>
    </Dialog>
  );
}
