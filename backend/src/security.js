/**
 * Lightweight API-key protection for Charon Bank.
 *
 * Callers (Streamer.bot actions and web dashboards) must send:
 *   X-API-Key: <secret>
 *
 * The secret comes from `API_SECRET` in `.env`. If it is empty, protection is
 * disabled (development mode) and a warning is logged at startup.
 *
 * This is a basic layer. For public deployments, place the service behind a
 * reverse proxy with HTTPS.
 */
function requireSecret(req, _res, next) {
  const secret = process.env.API_SECRET || '';
  if (!secret) return next();

  if (req.get('x-api-key') !== secret) {
    const err = new Error('Unauthorized');
    err.status = 401;
    err.code = 'unauthorized';
    return next(err);
  }
  return next();
}

module.exports = { requireSecret };
