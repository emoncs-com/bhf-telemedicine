class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const badRequest = (msg, code = 'bad_request') => new HttpError(400, msg, code);
const unauthorized = (msg = 'Please sign in', code = 'unauthorized') => new HttpError(401, msg, code);
const forbidden = (msg = 'You are not allowed to do this', code = 'forbidden') => new HttpError(403, msg, code);
const notFound = (msg = 'Not found', code = 'not_found') => new HttpError(404, msg, code);
const conflict = (msg, code = 'conflict') => new HttpError(409, msg, code);

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict };
