export class ApiError extends Error {
  constructor(status, { code, message } = {}) {
    super(message || 'Something went wrong');
    this.status = status;
    this.code = code;
  }
}

const WAKE_TRIES = 25;
const WAKE_PAUSE = 4000;
const LOST_PAUSES = [800, 2500]; // a weak signal often comes back within seconds

async function call(method, path, body, waited = 0, lost = 0) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
      body: form ? body : body && JSON.stringify(body),
    });
  } catch {
    // Reading again is safe, sending something twice may not be.
    if (method === 'GET' && lost < LOST_PAUSES.length) {
      await new Promise((done) => { setTimeout(done, LOST_PAUSES[lost]); });
      return call(method, path, body, waited, lost + 1);
    }
    throw new ApiError(0, { code: 'offline', message: 'No internet connection' });
  }
  if (!(res.headers.get('content-type') ?? '').includes('json')) {
    // Not from the portal: the host is still starting it. Reading again is safe, sending something twice may not be.
    if (method !== 'GET' || waited >= WAKE_TRIES) throw new ApiError(503, { code: 'waking', message: 'The portal is just waking up. Please try again in a minute.' });
    await new Promise((done) => { setTimeout(done, WAKE_PAUSE); });
    return call(method, path, body, waited + 1, lost);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

/** For a file the server makes, such as a backup. Fails if the file did not arrive whole. */
async function file(path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) return await res.blob();
  } catch {
    throw new ApiError(0, { code: 'offline', message: 'The file did not arrive whole. Please try again.' });
  }
  throw new ApiError(res.status, await res.json().catch(() => ({})));
}

const early = new Map();
/** Asks now for something a page will need in a moment. The first page that wants it gets this answer, once. */
export function getEarly(path) {
  const answer = call('GET', path);
  answer.catch(() => {}); // the page that takes it shows the error
  early.set(path, answer);
  setTimeout(() => early.delete(path), 15000);
}
function get(path) {
  const answer = early.get(path);
  early.delete(path);
  return answer ?? call('GET', path);
}

export const api = {
  file,
  get,
  post: (path, body = {}) => call('POST', path, body),
  put: (path, body) => call('PUT', path, body),
  del: (path, body) => call('DELETE', path, body),
};
