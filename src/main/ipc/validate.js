import { invalidArg } from '../errors.js';

// Small IPC argument validators (design §6): throw ERR_INVALID_ARGUMENT on bad input.

export function int(v, name, min = -Infinity, max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw invalidArg(`${name} must be an integer in range`);
  return v;
}

export function str(v, name) {
  if (typeof v !== 'string') throw invalidArg(`${name} must be a string`);
  return v;
}

export function oneOf(v, allowed, name) {
  if (!allowed.includes(v)) throw invalidArg(`${name} must be one of: ${allowed.join(', ')}`);
  return v;
}

export function intList(v, name) {
  if (!Array.isArray(v) || !v.every((x) => Number.isInteger(x))) throw invalidArg(`${name} must be a list of integers`);
  return v;
}
