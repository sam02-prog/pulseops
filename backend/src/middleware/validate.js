import mongoose from 'mongoose';

export function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const val = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(val)) {
      return res.status(400).json({ error: `Invalid ${paramName}` });
    }
    return next();
  };
}

function fieldErrorsFromZod(error) {
  const fieldErrors = {};
  for (const issue of error.issues || []) {
    const key = issue.path?.join('.') || '_';
    if (!fieldErrors[key]) fieldErrors[key] = [];
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: fieldErrorsFromZod(result.error),
      });
    }
    req.validatedBody = result.data;
    return next();
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: fieldErrorsFromZod(result.error),
      });
    }
    req.validatedQuery = result.data;
    return next();
  };
}
