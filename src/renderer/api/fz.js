// Thin wrapper over the preload bridge: unwraps {ok, data, error} and throws FzError.

export class FzError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function invoke(channel, payload) {
  const r = await window.fz.invoke(channel, payload);
  if (!r.ok) throw new FzError(r.error.code, r.error.message);
  return r.data;
}

export function on(channel, cb) {
  return window.fz.on(channel, cb);
}
