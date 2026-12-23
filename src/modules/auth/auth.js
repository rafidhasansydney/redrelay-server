import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { jwt } from 'better-auth/plugins';
import { db, mongoClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { BLOOD_GROUPS, ROLES, USER_STATUSES } from './constants.js';

export const JWT_ISSUER = 'redrelay-auth';
export const JWT_AUDIENCE = 'redrelay-api';

export const auth = betterAuth({
  database: mongodbAdapter(db, { client: mongoClient }),
  baseURL: env.authUrl,
  secret: env.authSecret,
  trustedOrigins: [env.clientOrigin],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: { type: ROLES, defaultValue: 'donor', required: false, input: false },
      status: { type: USER_STATUSES, defaultValue: 'active', required: false, input: false },
      bloodGroup: { type: BLOOD_GROUPS, required: true },
      district: { type: 'string', required: true },
      upazila: { type: 'string', required: true },
    },
  },
  session: { cookieCache: { enabled: false } },
  plugins: [
    jwt({
      disableSettingJwtHeader: true,
      jwt: {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expirationTime: '5m',
        definePayload: ({ user }) => ({ role: user.role }),
      },
    }),
  ],
});
