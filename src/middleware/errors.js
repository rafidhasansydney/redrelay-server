export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function notFound(req, res) {
  res.status(404).json({ message: 'API endpoint not found.' });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error instanceof HttpError ? error.status : error.type === 'entity.parse.failed' ? 400 : error.type === 'entity.too.large' ? 413 : 500;
  if (status === 500) console.error('API error:', error.name);
  res.status(status).json({ message: status === 500 ? 'An unexpected server error occurred.' : error instanceof HttpError ? error.message : 'Invalid request body.' });
}
