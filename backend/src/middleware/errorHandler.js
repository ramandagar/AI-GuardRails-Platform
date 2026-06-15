const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');
const { captureError } = require('../config/sentry');

function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let details = err.details || null;

  if (err.name === 'SqliteError') {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      statusCode = 409;
      message = 'A resource with that identifier already exists';
    } else if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      statusCode = 400;
      message = 'Referenced resource not found';
    } else if (err.code === 'SQLITE_CONSTRAINT_NOTNULL') {
      statusCode = 400;
      message = 'Required field is missing';
    } else {
      statusCode = 500;
      message = 'Database error occurred';
    }
    logger.error(`SQLite Error [${err.code}]: ${err.message}`);
  }

  if (err.name === 'ZodError') {
    statusCode = 400;
    message = 'Validation failed';
    details = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
      code: e.code,
    }));
    logger.warn(`Zod Validation Error: ${JSON.stringify(details)}`);
  }

  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid or expired token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token has expired';
  }

  // Log the error with context
  if (statusCode === 500) {
    logger.error(`Unhandled Error: ${err.message}`, {
      stack: err.stack,
      path: req.path,
      method: req.method,
      ip: req.ip,
      userId: req.user?.userId,
      requestId: req.id,
    });

    // Capture to Sentry with request context
    captureError(err, {
      url: req.originalUrl,
      method: req.method,
      userId: req.user?.userId,
      requestId: req.id,
    });
  } else {
    logger.warn(`Error [${statusCode}]: ${message}`, {
      path: req.path,
      method: req.method,
      userId: req.user?.userId,
    });
  }

  const response = {
    success: false,
    error: {
      message,
      statusCode,
    },
  };

  if (details) {
    response.error.details = details;
  }

  // Only include stack trace in development
  if (process.env.NODE_ENV === 'development' && statusCode === 500) {
    response.error.stack = err.stack;
  }

  // Include request ID for debugging
  if (req.id) {
    response.error.requestId = req.id;
  }

  res.status(statusCode).json(response);
}

module.exports = errorHandler;
