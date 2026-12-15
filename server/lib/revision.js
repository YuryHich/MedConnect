// Оптимистическая блокировка: запись меняется только если клиент прислал
// тот же номер revision, что лежит в базе. Иначе 409 STALE_REVISION и свежая
// запись в теле ответа, чтобы клиент сохранил ввод и показал изменения.
const { httpError } = require('./errors');

function parseRevision(raw) {
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) return raw;
  if (typeof raw === 'string' && /^(0|[1-9]\d{0,8})$/.test(raw)) return Number(raw);
  return null;
}

// Забирает revision из тела, остальное возвращает для валидации полей
function takeRevision(body) {
  const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const { revision, ...rest } = source;
  const parsed = parseRevision(revision);
  if (parsed === null) {
    throw httpError(400, 'Укажите номер версии записи revision — целое число от 0', {
      code: 'REVISION_REQUIRED',
    });
  }
  return { revision: parsed, rest };
}

/**
 * UPDATE ... WHERE id = :id AND revision = :expected.
 * loadCurrent возвращает актуальное представление записи для ответа 409.
 */
async function updateWithRevision(Model, id, expected, values, { transaction, loadCurrent, message }) {
  const [count] = await Model.update(
    { ...values, revision: expected + 1 },
    { where: { id, revision: expected }, transaction }
  );
  if (count > 0) return;
  const current = await loadCurrent();
  if (!current) throw httpError(404, 'Запись не найдена или уже удалена');
  throw httpError(409, message || 'Запись только что изменил другой пользователь', {
    code: 'STALE_REVISION',
    current,
  });
}

function assertRevision(record, expected, current, message) {
  if (record.revision !== expected) {
    throw httpError(409, message || 'Запись только что изменил другой пользователь', {
      code: 'STALE_REVISION',
      current,
    });
  }
}

module.exports = { parseRevision, takeRevision, updateWithRevision, assertRevision };
