const LONGEST = 1600;
const PAGE = 1280;

async function redraw(file, longest, quality) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return new Promise((done) => { canvas.toBlob(done, 'image/jpeg', quality); });
}

/** Phone photos are often 5 to 12 MB. A page of a book stays readable at this size and sends fast on a slow network. */
export async function shrinkPhoto(file) {
  if (!file.type.startsWith('image/') || file.size < 400 * 1024) return file;
  try {
    const blob = await redraw(file, LONGEST, 0.82);
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
  } catch {
    return file; // the server says what is wrong with it
  }
}

/** A page of the child's notebook, always drawn anew: small, and without the place and time that phones write into photos. */
export async function pagePhoto(file) {
  let blob = null;
  try {
    blob = await redraw(file, PAGE, 0.62);
    if (blob?.size > 500 * 1024) blob = await redraw(file, PAGE, 0.35);
  } catch { /* said below */ }
  if (!blob) throw Object.assign(new Error('This photo cannot be read. Please take it again.'), { code: 'photo_unreadable' });
  return blob;
}
