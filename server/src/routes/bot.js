import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Homework, STAFF, Student } from '../models.js';
import { bad, HttpError, isObject, need, str } from '../http.js';
import { isDay } from '../dates.js';
import { className } from '../status.js';
import { askBot, chatOn } from '../bot.js';
import { panelClass } from './panel.js';
import { hideNames } from '../names.js';

export const bot = Router();

const perTeacher = rateLimit({
  windowMs: 5 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.user?.id ?? req.panel.id,
  message: { code: 'too_many', message: 'Please wait a few minutes' },
});

bot.post('/classes/:id/chat', need(...STAFF, 'panel'), perTeacher, async (req, res) => {
  const room = await panelClass(req);
  if (!chatOn()) throw new HttpError(503, 'chat_off', 'Chat is not set up yet');
  const said = str(req.body.text, 'Message', { max: 300 });
  const { day } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  const past = (Array.isArray(req.body.history) ? req.body.history : []).slice(-6).filter(isObject);
  const [students, homework] = await Promise.all([
    Student.find({ classroom: room._id }).select('name').lean(),
    Homework.find({ classroom: room._id, dueOn: day }).select('subject title').lean(),
  ]);
  const names = students.map((s) => s.name);
  const messages = [...past.map((m) => ({ role: m.from === 'bot' ? 'assistant' : 'user', text: str(m.text, 'Message', { max: 400 }) })), { role: 'user', text: said }]
    .map((m) => ({ role: m.role, content: hideNames(m.text, names) }));
  const reply = await askBot({ className: className(room), homework: homework.map((h) => hideNames(`${h.subject}: ${h.title}`, names)), messages });
  res.json({ reply });
});
