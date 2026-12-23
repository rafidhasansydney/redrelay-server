import { auth } from '../modules/auth/auth.js';
import { env } from '../config/env.js';
import { createRequireAuth } from './auth-guard.js';
export { requireRole, requireActive } from './auth-guard.js';
export const requireAuth = createRequireAuth(auth, env.authUrl);
