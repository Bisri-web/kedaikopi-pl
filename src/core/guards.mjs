import { HttpError, forbidden, notFound, unauthorized } from '../lib/errors.mjs';

export const PERAN = ['PEMILIK', 'KASIR', 'PRAMUSAJI', 'BARISTA', 'STAF_DAPUR'];

export function currentUser(req) {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function only(user, ...roles) {
  if (!roles.includes(user.peran)) {
    throw forbidden(`Peran ${user.peran} tidak berwenang untuk tindakan ini`);
  }
  return user;
}

export function requireFeature(ctx, key) {
  if (!ctx.config.isEnabled(key)) {
    const meta = ctx.config.model.index.get(key);
    const name = meta ? meta.name : key;
    throw new HttpError(404, 'FEATURE_NOT_ACTIVE', `Fitur "${name}" tidak aktif pada produk ${ctx.config.name}`);
  }
}

export function featureGuard(ctx, ...keys) {
  return (req, res, next) => {
    for (const key of keys) requireFeature(ctx, key);
    return next();
  };
}
