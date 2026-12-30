/**
 * Phones write the place, the time and the kind of phone into a photo. This keeps only what is needed to draw it.
 * Gives null when the bytes are not a whole JPEG.
 */
export function bareJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at += 1; continue; } // a filler byte
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    if (end < at + 4 || end > bytes.length) return null;
    // From here on it is the picture itself, up to its end mark. Whatever a phone adds after that is left out.
    if (marker === 0xda) {
      const last = bytes.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (last < end) return null;
      parts.push(bytes.subarray(at, last + 2));
      return Buffer.concat(parts);
    }
    // APP1 to APP13, APP15 and comments hold details about the photo. APP14 says how the colours are stored.
    const details = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (!details) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}
