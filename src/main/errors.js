import { ERR } from '../shared/constants/index.js';

export class AppError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function invalidArg(message) {
  return new AppError(ERR.INVALID_ARGUMENT, message);
}
