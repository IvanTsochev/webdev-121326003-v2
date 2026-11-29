// A rule said no. `code` says which rule; the HTTP layer turns it into a status code.
// `message` is a sentence a person can read.
class ServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}

module.exports = { ServiceError };
