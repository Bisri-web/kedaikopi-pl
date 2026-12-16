export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new HttpError(400, code, message, details);
export const unauthorized = (message = 'Silakan login terlebih dahulu') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Anda tidak memiliki izin untuk tindakan ini') => new HttpError(403, 'FORBIDDEN', message);
export const notFound = (code = 'NOT_FOUND', message = 'Data tidak ditemukan') => new HttpError(404, code, message);
export const conflict = (code, message) => new HttpError(409, code, message);
