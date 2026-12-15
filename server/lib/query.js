// Разбор параметров списков: поиск, пагинация, сортировка.
const { getLimits } = require('../config/limits');

function listParams(query, { sorts, defaultSort, defaultOrder = 'asc', defaultLimit = 10 }) {
  const { LIMIT_MAX, QUERY_MAX } = getLimits();
  const rawSearch = typeof query.search === 'string' ? query.search : '';
  const search = rawSearch.trim().slice(0, QUERY_MAX).replace(/[%_\\]/g, (ch) => `\\${ch}`);
  const limitNum = Number(query.limit);
  const offsetNum = Number(query.offset);
  const limit = Number.isInteger(limitNum) && limitNum > 0 ? Math.min(limitNum, LIMIT_MAX) : defaultLimit;
  const offset = Number.isInteger(offsetNum) && offsetNum > 0 ? Math.min(offsetNum, 1e6) : 0;
  const sort = Object.prototype.hasOwnProperty.call(sorts, query.sort) ? query.sort : defaultSort;
  const order = query.order === 'desc' ? 'DESC' : query.order === 'asc' ? 'ASC' : defaultOrder.toUpperCase();
  return { search, limit, offset, sort, order };
}

module.exports = { listParams };
