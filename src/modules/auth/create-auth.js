import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import { APIError } from 'better-auth/api';
import locations from './locations.json' with { type: 'json' };
import { BLOOD_GROUPS, ROLES, USER_STATUSES } from './constants.js';

export const JWT_ISSUER = 'redrelay-auth';
export const JWT_AUDIENCE = 'redrelay-api';

function validateProfile(user, partial=false) {
  const validText=(value,max)=>typeof value==='string' && value.trim().length>0 && value.length<=max;
  const need=(field)=>!partial || user[field] !== undefined;
  if (need('name') && !validText(user.name,100)) throw new APIError('BAD_REQUEST',{message:'Enter a valid full name.'});
  if (need('bloodGroup') && !BLOOD_GROUPS.includes(user.bloodGroup)) throw new APIError('BAD_REQUEST',{message:'Select a valid blood group.'});
  if (need('district') || need('upazila')) {
    if (!Object.hasOwn(locations,user.district) || !locations[user.district].includes(user.upazila)) throw new APIError('BAD_REQUEST',{message:'Select a valid district and upazila together.'});
  }
  if (need('image')) {
    let url;
    try { url=new URL(user.image); } catch {}
    if (url?.protocol!=='https:' || url.hostname!=='i.ibb.co') throw new APIError('BAD_REQUEST',{message:'Upload a valid profile photo.'});
  }
}
export function createAuth(database, env) { return betterAuth({
  database,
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
  databaseHooks: { user: { create: { before: async user => { validateProfile(user); return { data: user }; } }, update: { before: async user => { validateProfile(user,true); return { data: user }; } } } },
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
}
