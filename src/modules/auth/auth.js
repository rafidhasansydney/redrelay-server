import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { db, mongoClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { createAuth } from './create-auth.js';
export { JWT_ISSUER, JWT_AUDIENCE } from './create-auth.js';

export const auth = createAuth(mongodbAdapter(db, { client: mongoClient }), env);
