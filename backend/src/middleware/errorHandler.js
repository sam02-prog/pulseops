const isProduction = () => process.env.NODE_ENV === 'production';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = err.statusCode || err.status || 500;
  let message = status < 500 ? err.message : 'Internal server error';

  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON body';
  }

  // Invalid MongoDB ObjectId cast
  if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path || 'id'}`;
  }

  // Mongoose schema validation
  if (err.name === 'ValidationError' && err.errors) {
    status = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  }

  // Duplicate key (e.g. email already registered)
  if (err.code === 11000) {
    status = 409;
    message = 'Resource already exists';
  }

  // CORS rejection
  if (err.message === 'Origin not allowed by CORS') {
    status = 403;
  }

  if (status >= 500) {
    console.error('[error]', err);
  }

  res.status(status).json({
    error: message,
    ...(!isProduction() && status >= 500 ? { detail: err.message } : {}),
  });
}
