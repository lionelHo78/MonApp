export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) =>
  new HttpError(400, "bad_request", message, details);

export const unauthorized = (message = "Authentification requise.") =>
  new HttpError(401, "unauthorized", message);

export const forbidden = (message = "Action non autorisée.") =>
  new HttpError(403, "forbidden", message);

export const notFound = (message = "Ressource introuvable.") =>
  new HttpError(404, "not_found", message);

export const conflict = (message, details) =>
  new HttpError(409, "conflict", message, details);

export const tooManyRequests = (message) =>
  new HttpError(429, "rate_limited", message);

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
