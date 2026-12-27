import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Only messages written for users leave the server; everything else is logged. */
// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by their four arguments
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, ...(err.code ? { code: err.code } : {}) });
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return res.status(400).json({ message: `${issue.path.join('.') || 'Request'}: ${issue.message}` });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id' });
  if (err.code === 11000) return res.status(409).json({ message: 'That already exists' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  console.error(`[error] ${req.method} ${req.baseUrl}${req.route?.path || ''}`, err);
  res.status(500).json({ message: 'Something went wrong' });
}
