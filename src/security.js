/**
 * Proteksi ringan API. Semua request harus membawa header:
 *   X-API-Key: <secret>
 * Secret dari env API_SECRET. Jika kosong, proteksi nonaktif (mode develop).
 */
function requireSecret(req, _res, next) {
  const secret = process.env.API_SECRET || '';
  if (!secret) return next();

  if (req.get('x-api-key') !== secret) {
    const err = new Error('Unauthorized');
    err.status = 401;
    return next(err);
  }
  return next();
}

module.exports = { requireSecret };
