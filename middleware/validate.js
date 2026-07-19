function escapeHtml(str) {
  if (typeof str !== "string") return str;
  return str.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function sanitizeString(value, { maxLength = 4000, required = false, field = "Field" } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new Error(`${field} wajib diisi`);
    return null;
  }
  if (typeof value !== "string") throw new Error(`${field} tidak valid`);
  const trimmed = value.trim();
  if (required && trimmed.length === 0) throw new Error(`${field} wajib diisi`);
  if (trimmed.length > maxLength) throw new Error(`${field} terlalu panjang (maks ${maxLength})`);
  return trimmed;
}

function sanitizeInt(value, { min = null, max = null, field = "Field" } = {}) {
  const num = parseInt(value, 10);
  if (Number.isNaN(num)) throw new Error(`${field} harus berupa angka`);
  if (min !== null && num < min) throw new Error(`${field} tidak valid`);
  if (max !== null && num > max) throw new Error(`${field} tidak valid`);
  return num;
}

function sanitizeFriendId(value) {
  if (value === undefined || value === null || value === "") throw new Error("User ID wajib diisi");
  const str = String(value).trim();
  if (!/^\d{8}$/.test(str)) {
    if (str.length < 8) throw new Error("User ID minimal 8 digit");
    if (str.length > 8) throw new Error("User ID maksimal 8 digit");
    throw new Error("User ID hanya boleh berisi angka");
  }
  return str;
}

function sanitizeArray(value, { of = "int", max = 100 } = {}) {
  let arr = value;
  if (typeof value === "string") {
    try { arr = JSON.parse(value); } catch { arr = []; }
  }
  if (!Array.isArray(arr)) arr = [];
  if (arr.length > max) arr = arr.slice(0, max);
  if (of === "int") return arr.map(Number).filter((n) => !Number.isNaN(n));
  if (of === "string") return arr.map((s) => sanitizeString(s, { maxLength: 100 })).filter(Boolean);
  return arr;
}

module.exports = { escapeHtml, sanitizeString, sanitizeInt, sanitizeFriendId, sanitizeArray };
