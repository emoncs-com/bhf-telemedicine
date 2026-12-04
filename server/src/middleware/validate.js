const { badRequest } = require('../utils/errors');

// Strict schemas reject unknown keys, so objects like {"$gt": ""} never reach the database.
const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first.path.join('.') || source;
    return next(badRequest(`${where}: ${first.message}`, 'validation_error'));
  }
  req.valid = { ...(req.valid || {}), [source]: result.data };
  return next();
};

module.exports = { validate };
