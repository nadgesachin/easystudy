export class ApiError extends Error {
  constructor(status, { code, message } = {}) {
    super(message || 'Something went wrong');
    this.status = status;
    this.code = code;
  }
}

async function call(method, path, body) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
      body: form ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: 'offline', message: 'No internet connection' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  get: (path) => call('GET', path),
  post: (path, body = {}) => call('POST', path, body),
  put: (path, body) => call('PUT', path, body),
  del: (path, body) => call('DELETE', path, body),
};
