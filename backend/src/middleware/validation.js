const { z } = require('zod');
const { ValidationError } = require('../utils/errors');

function validateBody(schema) {
  return (req, res, next) => {
    try {
      const result = schema.safeParse(req.body);
      if (!result.success) {
        const validationError = new Error('Validation failed');
        validationError.name = 'ZodError';
        validationError.errors = result.error.errors;
        return next(validationError);
      }
      req.body = result.data;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function validateQuery(schema) {
  return (req, res, next) => {
    try {
      const result = schema.safeParse(req.query);
      if (!result.success) {
        const validationError = new Error('Validation failed');
        validationError.name = 'ZodError';
        validationError.errors = result.error.errors;
        return next(validationError);
      }
      req.query = result.data;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function validateParams(schema) {
  return (req, res, next) => {
    try {
      const result = schema.safeParse(req.params);
      if (!result.success) {
        const validationError = new Error('Validation failed');
        validationError.name = 'ZodError';
        validationError.errors = result.error.errors;
        return next(validationError);
      }
      req.params = result.data;
      next();
    } catch (err) {
      next(err);
    }
  };
}

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().positive().max(100).default(20),
});

const idParamSchema = z.object({
  id: z.string().min(1, 'ID is required'),
});

module.exports = {
  validateBody,
  validateQuery,
  validateParams,
  paginationSchema,
  idParamSchema,
};
