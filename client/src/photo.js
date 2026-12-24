const LONGEST = 1600;

/** Phone photos are often 5 to 12 MB. A page of a book stays readable at this size and sends fast on a slow network. */
export async function shrinkPhoto(file) {
  if (!file.type.startsWith('image/') || file.size < 400 * 1024) return file;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.82); });
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
  } catch {
    return file; // the server says what is wrong with it
  }
}
