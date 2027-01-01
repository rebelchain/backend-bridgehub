const { Prisma } = require('@prisma/client');
const config = require('../config/config');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');

const handlePrismaClientError = (err) => {
  switch (err.code) {
    case 'P2002':
      return new ApiError(409, `Duplicate field value: ${err.meta?.target || 'unique constraint'}`, true, err.stack);
    case 'P2025':
      return new ApiError(404, 'Requested record not found', true, err.stack);
    case 'P2014':
      return new ApiError(400, `Invalid relation ID: ${err.meta?.target || ''}`, true, err.stack);
    case 'P2003':
      return new ApiError(400, `Foreign key constraint failed: ${err.meta?.field_name || ''}`, true, err.stack);
    default:
      return new ApiError(500, 'Database operation failed', false, err.stack);
  }
};

const errorConverter = (err, req, res, next) => {
  let error = err;
  if (!(error instanceof ApiError)) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      error = handlePrismaClientError(err);
    } else if (err instanceof Prisma.PrismaClientInitializationError) {
      error = new ApiError(503, 'Database connection unavailable', false, err.stack);
    } else if (err instanceof Prisma.PrismaClientValidationError) {
      error = new ApiError(400, 'Invalid database query payload', true, err.stack);
    } else {
      const statusCode = error.statusCode && typeof error.statusCode === 'number' ? error.statusCode : 500;
      const message = error.message || 'Internal Server Error';
      error = new ApiError(statusCode, message, statusCode < 500, err.stack);
    }
  }
  next(error);
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let { statusCode, message } = err;

  if (!statusCode || typeof statusCode !== 'number') {
    statusCode = 500;
  }

  if (config.env === 'production' && !err.isOperational) {
    statusCode = 500;
    message = 'Internal Server Error';
  }

  res.locals.errorMessage = err.message;

  const response = {
    success: false,
    code: statusCode,
    message: message || 'An error occurred',
    requestId: req.id,
    ...(config.env === 'development' && { stack: err.stack }),
  };

  if (config.env === 'development' || statusCode >= 500) {
    logger.error(`[req:${req.id || '-'}] ${statusCode} - ${err.message}`, { stack: err.stack });
  }

  res.status(statusCode).json(response);
};

module.exports = {
  errorConverter,
  errorHandler,
};
