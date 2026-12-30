import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { isOpen } from '../dates.js';
import { bad, HttpError, id, need, notFound, ownClass } from '../http.js';
import { bareJpeg } from '../jpeg.js';
import { ClassRoom, Homework, PagePhoto, photoEnd, STAFF, Student } from '../models.js';
import { noteAccess } from '../access.js';
import { className } from '../status.js';

export const photos = Router();

/** The phone makes a photo about 150 KB small. Anything far bigger did not come from the portal's own page. */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 700 * 1024, files: 1 } });
/** Photos may never push homework and signs out of a free database. */
const SHARE = 0.3;

/** For the teachers of the class only, not for the admins: the class teacher, and a subject teacher for the homework they gave. */
export const seesPhotos = (user, room, homework) => user._id.equals(room.teacher)
  || (user.role === 'teacher' && user._id.equals(homework.by));

/** The child and the homework, if this parent may add or remove a photo for them now. */
async function ownPage(req) {
  const studentId = id(req.params.id, 'student');
  if (!req.parent.students.some((s) => s.equals(studentId))) throw notFound('Student not found');
  const student = await Student.findById(studentId);
  const homework = await Homework.findOne({ _id: id(req.params.homeworkId, 'homework'), classroom: student?.classroom });
  if (!homework) throw notFound('Homework not found');
  return { student, homework };
}

photos.put('/parent/children/:id/photos/:homeworkId', need('parent'), upload.single('photo'), async (req, res) => {
  const { student, homework } = await ownPage(req);
  if (!isOpen(homework.dueOn)) throw new HttpError(409, 'closed', 'Sign-off for this day has closed');
  if (!await ClassRoom.exists({ _id: student.classroom, photos: true })) throw new HttpError(403, 'photos_off', 'This class does not use photos');
  const data = req.file && bareJpeg(req.file.buffer);
  if (!data) throw bad('This photo cannot be read. Please take it again.', 'photo_unreadable');
  const [used] = await PagePhoto.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]);
  if ((used?.bytes ?? 0) + data.length > config.databaseMb * 1024 * 1024 * SHARE) throw new HttpError(507, 'photos_full', 'There is no space for photos right now. Your sign is enough.');
  const target = { homework: homework._id, student: student._id };
  // A new photo gets a new address, so nobody sees the old one from the browser's memory.
  await PagePhoto.deleteOne(target);
  const photo = await PagePhoto.create({
    ...target, classroom: student.classroom, parent: req.parent._id, data, size: data.length,
    expiresAt: photoEnd(homework.dueOn),
  });
  res.status(201).json({ id: photo.id });
});

photos.delete('/parent/children/:id/photos/:homeworkId', need('parent'), async (req, res) => {
  const { student, homework } = await ownPage(req);
  await PagePhoto.deleteOne({ homework: homework._id, student: student._id });
  res.json({ ok: true });
});

/** The room, if this member of staff may see the photo. To everybody else it does not exist. */
async function teachersPhoto(req, photo) {
  const room = await ownClass(req, photo.classroom).catch((err) => { throw err.status === 404 ? notFound('Photo not found') : err; });
  const homework = await Homework.findById(photo.homework).select('by').lean();
  if (!homework || !seesPhotos(req.user, room, homework)) throw notFound('Photo not found');
  return room;
}

photos.get('/photos/:id', need('parent', ...STAFF), async (req, res) => {
  const photo = await PagePhoto.findById(id(req.params.id));
  if (!photo) throw notFound('Photo not found');
  if (!req.parent?.students.some((s) => s.equals(photo.student))) {
    if (!req.user) throw notFound('Photo not found');
    const room = await teachersPhoto(req, photo);
    await noteAccess(req.user, `Opened notebook photos of class ${className(room)}`, room.school);
  }
  res.set({ 'Content-Type': 'image/jpeg', 'Content-Disposition': 'inline; filename="page.jpg"' });
  res.send(photo.data);
});

/** For a photo that should not be here, such as one that shows the child. */
photos.delete('/photos/:id', need(...STAFF), async (req, res) => {
  const photo = await PagePhoto.findById(id(req.params.id)).select('-data');
  if (!photo) throw notFound('Photo not found');
  await teachersPhoto(req, photo);
  await PagePhoto.deleteOne({ _id: photo._id });
  res.json({ ok: true });
});
