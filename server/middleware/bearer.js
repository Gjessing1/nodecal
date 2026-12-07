const { verifyToken } = require('../integrations/tokens');

// Assistant sessions in Termate read and change the calendar with a `calendar`
// integration token instead of the login cookie, which they never hold. Caddy
// lets a request past SSO when it carries an Authorization header on one of the
// paths below, so this gate must reject anything short of a valid token on its
// own: with BYPASS_AUTH=true nothing behind it checks again.

// Events, tasks and the lists needed to address them. Settings, sync, push and
// token management stay cookie-only, so a leaked token cannot mint another or
// change how the app behaves.
const CALENDAR_PATHS = [
  /^\/events(\/|$)/,
  /^\/tasks(\/|$)/,
  /^\/calendars$/,
  /^\/task-sources$/,
  /^\/nlp\/parse(-task)?$/,
];

/**
 * How many Authorization headers the request carries, empty ones included.
 * Caddy matches any of the values while Node keeps only the first, so the
 * presence of the header decides, never its parsed value.
 * @param {import('express').Request} req
 */
function countAuthorization(req) {
  let count = 0;
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    if (req.rawHeaders[i].toLowerCase() === 'authorization') count += 1;
  }
  return count;
}

/** @param {import('express').Response} res */
function unauthorized(res) {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({ error: 'Unauthorized' });
}

/**
 * Mounted on /api ahead of the session gate. Requests without an
 * Authorization header pass through untouched to the cookie gate.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function bearerGate(req, res, next) {
  const headers = countAuthorization(req);
  if (headers === 0) return next();
  if (headers > 1) return unauthorized(res);
  const match = (req.get('authorization') || '').match(/^Bearer\s+(\S+)$/i);
  const record = match ? verifyToken(match[1]) : null;
  if (!record) return unauthorized(res);
  if (record.scope !== 'calendar') {
    return res.status(403).json({ error: 'This token only reads the agenda' });
  }
  if (!CALENDAR_PATHS.some((pattern) => pattern.test(req.path))) {
    return res.status(403).json({ error: 'Tokens reach events and tasks only' });
  }
  // Lets the session gate after this one wave the request through.
  res.locals.integrationToken = record;
  next();
}

module.exports = { bearerGate };
