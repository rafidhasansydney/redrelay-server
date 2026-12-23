import { createLocalJWKSet, jwtVerify } from 'jose';
import { fromNodeHeaders } from 'better-auth/node';
import { JWT_ISSUER, JWT_AUDIENCE } from '../modules/auth/create-auth.js';
import { HttpError } from './errors.js';
import { ROLES, USER_STATUSES } from '../modules/auth/constants.js';

// Resolve Better Auth's public signing keys in-process; no external network round trip.
export function createRequireAuth(auth, authUrl) {
let cachedKeys;
let cachedAt = 0;
async function getKeys(refresh = false) {
  if (!refresh && cachedKeys && Date.now() - cachedAt < 5 * 60 * 1000) return cachedKeys;
  const response = await auth.handler(new Request(new URL('/api/auth/jwks', authUrl)));
  if (!response.ok) throw new Error('JWT public key lookup failed.');
  cachedKeys = createLocalJWKSet(await response.json());
  cachedAt = Date.now();
  return cachedKeys;
}

async function verifyToken(token) {
  const options = { issuer: JWT_ISSUER, audience: JWT_AUDIENCE, algorithms: ['EdDSA'], requiredClaims: ['sub', 'exp', 'iat'] };
  try {
    return (await jwtVerify(token, await getKeys(), options)).payload;
  } catch (error) {
    if (error.code !== 'ERR_JWKS_NO_MATCHING_KEY') throw error;
    return (await jwtVerify(token, await getKeys(true), options)).payload;
  }
}

return async function requireAuth(req, res, next) {
  const match = req.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]+)$/i);
  if (!match) return next(new HttpError(401, 'Please sign in.'));
  let claims;
  try {
    claims = await verifyToken(match[1]);
  } catch {
    return next(new HttpError(401, 'Invalid or expired access token.'));
  }
  // Re-check the actual session and current user, rather than trusting stale role claims.
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  const user = session?.user;
  if (!user || user.id !== claims.sub || !ROLES.includes(user.role) || !USER_STATUSES.includes(user.status)) {
    return next(new HttpError(401, 'Please sign in again.'));
  }
  req.user = user;
  next();
};
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'Please sign in.'));
  if (!roles.includes(req.user.role) || req.user.status !== 'active') {
    return next(new HttpError(403, 'You do not have permission to perform this action.'));
  }
  next();
};

export const requireActive = (req, res, next) => {
  if (req.user?.status !== 'active') return next(new HttpError(403, 'Your account is blocked.'));
  next();
};
