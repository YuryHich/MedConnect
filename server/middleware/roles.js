// Ролевая модель доступа (RBAC). Используется после authenticate.
const { httpError } = require('../lib/errors');

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Требуется вход в систему', { code: 'AUTH_REQUIRED' }));
    if (!roles.includes(req.user.role)) {
      return next(httpError(403, 'Недостаточно прав для этого действия', { code: 'FORBIDDEN' }));
    }
    return next();
  };
}

const isAdmin = requireRole('admin');
const isStaff = requireRole('doctor', 'admin');

module.exports = { requireRole, isAdmin, isStaff };
