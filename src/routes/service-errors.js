// Turns a ServiceError into a status code and a readable { error }. Anything else goes on to
// the app's error handler, which answers 500.
const { ServiceError } = require('../services/errors');

const STATUS = {
  invalid_input: 400,
  wrong_credentials: 401,
  forbidden: 403,
  unverified_email: 403,
  not_found: 404,
  invalid_event: 422,
  event_full: 409,
  event_started: 409,
  already_signed_up: 409,
  account_conflict: 409,
  too_many_attempts: 429,
  too_many_requests: 429,
};

function sendServiceError(err, res, next) {
  if (err instanceof ServiceError && STATUS[err.code]) {
    return res.status(STATUS[err.code]).json({ error: err.message });
  }
  next(err);
}

module.exports = { sendServiceError, STATUS };
