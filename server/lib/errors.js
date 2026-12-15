// Единый формат ошибок API: { error, code?, details?, current? }.
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    Object.assign(this, extra);
  }
}

const httpError = (status, message, extra) => new HttpError(status, message, extra);

function validationError(details) {
  const messages = Object.values(details);
  return new HttpError(400, messages.join('; '), { code: 'VALIDATION', details });
}

module.exports = { HttpError, httpError, validationError };
