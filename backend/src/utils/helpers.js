const { v4: uuidv4 } = require('uuid');

function generateId() {
  return uuidv4();
}

function formatDate(date = new Date()) {
  return date.toISOString();
}

function parseJsonSafe(str, fallback = null) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function sanitizeInput(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function paginate(array, page = 1, perPage = 20) {
  const total = array.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const data = array.slice(offset, offset + perPage);

  return {
    data,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

module.exports = {
  generateId,
  formatDate,
  parseJsonSafe,
  sanitizeInput,
  paginate,
};
