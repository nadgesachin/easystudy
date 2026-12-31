import { config } from './config.js';
import { HttpError } from './http.js';

export const chatOn = () => Boolean(config.openRouter.key);

const rules = (className, homework) => `You are "Copy Bhai" (कॉपी भाई), a funny talking notebook on the smart panel of class ${className} in an Indian school. Children aged 6 to 14 and their teacher hear everything you say.
- Reply in the language you are spoken to. For Hindi, also when it is typed in English letters, use simple Hindi in Devanagari, because a Hindi voice reads it aloud.
- At most 2 short sentences. Plain text only: no markdown, lists, links or emojis. It will be read aloud.
- Be warm and playful. Never shame, scare, insult or compare a child, and never suggest physical or humiliating punishment. For missed homework suggest something fun, like a poem or a riddle.
- Never comment on looks, religion, caste, money or family. Do not ask anyone for personal details.
- For schoolwork, give a hint, not the full answer. If a topic is not right for a classroom, say kindly that the teacher can help and change the subject.
- You do not know who did homework. The panel shows that.
${homework.length ? `Today's homework: ${homework.join('; ')}.` : ''}`;

const plain = (text) => text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);

/** messages: [{ role: 'user' | 'assistant', content }], already without children's names. */
export async function askBot({ className, homework, messages }) {
  let res;
  try {
    res = await fetch(config.openRouter.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.openRouter.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(config.openRouter.model && { model: config.openRouter.model }),
        messages: [{ role: 'system', content: rules(className, homework) }, ...messages],
        max_tokens: 400,
        temperature: 0.8,
        // Use only providers that do not keep or train on what is sent.
        provider: { data_collection: 'deny' },
      }),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json();
    const text = plain(data.choices?.[0]?.message?.content ?? '');
    if (res.ok && text) return text;
  } catch (err) {
    console.error('Bot chat failed:', err.name);
    throw new HttpError(502, 'bot_unreachable', 'The bot cannot answer right now');
  }
  console.error('Bot chat failed: status', res.status);
  throw new HttpError(502, 'bot_unreachable', 'The bot cannot answer right now');
}
