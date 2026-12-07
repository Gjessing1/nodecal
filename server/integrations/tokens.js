const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Bearer tokens for clients that cannot follow the SSO login: the Glance widget
// and assistant sessions in Termate. Only a SHA-256 of each token is kept: the
// token itself is shown once, when it is created, and a leaked tokens.json opens
// nothing.
const TOKENS_FILE = process.env.NODECAL_TOKENS_FILE || '/config/tokens.json';

// What a token opens. `agenda` reads the Glance agenda only. `calendar` also
// reads and writes events and tasks (middleware/bearer.js). Records written
// before scopes existed have none and stay `agenda`, so no existing token gains
// write access.
/** @param {unknown} value @returns {'agenda'|'calendar'} */
function normalizeScope(value) {
  return value === 'calendar' ? 'calendar' : 'agenda';
}

/**
 * @typedef {object} TokenRecord
 * @property {string} id
 * @property {string} label
 * @property {string} hash - hex SHA-256 of the token
 * @property {'agenda'|'calendar'} [scope] - absent on records older than scopes
 * @property {string} createdAt
 * @property {string|null} lastUsedAt
 */

/** @returns {TokenRecord[]} */
function readTokens() {
  try {
    const data = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
    if (Array.isArray(data.tokens)) return data.tokens;
  } catch {
    /* no tokens yet */
  }
  return [];
}

/** @param {TokenRecord[]} tokens */
function writeTokens(tokens) {
  fs.mkdirSync(path.dirname(TOKENS_FILE), { recursive: true });
  fs.writeFileSync(TOKENS_FILE, JSON.stringify({ tokens }, null, 2), 'utf8');
}

/** @param {string} token */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** The listing Settings shows: never the hash. */
function listTokens() {
  const list = [];
  for (const record of readTokens()) {
    list.push({
      id: record.id,
      label: record.label,
      scope: normalizeScope(record.scope),
      createdAt: record.createdAt,
      lastUsedAt: record.lastUsedAt,
    });
  }
  return list;
}

/**
 * @param {string} label
 * @param {unknown} [scope] - anything but 'calendar' makes an agenda token
 * @returns {{ id: string, label: string, scope: string, token: string }} the only time the token is returned
 */
function createToken(label, scope) {
  const token = `ncl_${crypto.randomBytes(32).toString('base64url')}`;
  const record = {
    id: crypto.randomBytes(6).toString('hex'),
    label:
      String(label || '')
        .trim()
        .slice(0, 60) || 'Integration',
    hash: hashToken(token),
    scope: normalizeScope(scope),
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  };
  writeTokens([...readTokens(), record]);
  return { id: record.id, label: record.label, scope: record.scope, token };
}

/** @param {string} id @returns {boolean} whether a token was removed */
function revokeToken(id) {
  const tokens = readTokens();
  const kept = tokens.filter((record) => record.id !== id);
  if (kept.length === tokens.length) return false;
  writeTokens(kept);
  return true;
}

/**
 * The record a presented token belongs to, stamping when it was last used.
 * @param {string} token
 * @returns {TokenRecord|null}
 */
function verifyToken(token) {
  if (!token) return null;
  const presented = Buffer.from(hashToken(token), 'hex');
  const tokens = readTokens();
  for (const record of tokens) {
    const stored = Buffer.from(record.hash, 'hex');
    if (stored.length !== presented.length || !crypto.timingSafeEqual(stored, presented)) continue;
    record.lastUsedAt = new Date().toISOString();
    try {
      writeTokens(tokens);
    } catch {
      /* the stamp is informational; a read-only disk must not lock the client out */
    }
    return { ...record, scope: normalizeScope(record.scope) };
  }
  return null;
}

module.exports = { listTokens, createToken, revokeToken, verifyToken };
