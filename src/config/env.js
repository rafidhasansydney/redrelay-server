import 'dotenv/config';

const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment setting: ${name}`);
  return value;
};

function origin(name) {
  const value = required(name);
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an HTTP(S) origin with no path or credentials.`);
  }
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    throw new Error(`${name} must use HTTPS in production.`);
  }
  return url.origin;
}

const secret = required('BETTER_AUTH_SECRET');
if (secret.length < 32) throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters.');
const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');

export const env = Object.freeze({
  port,
  mongoUri: required('MONGODB_URI'),
  mongoDb: process.env.MONGODB_DB?.trim() || 'redrelay',
  authSecret: secret,
  authUrl: origin('BETTER_AUTH_URL'),
  clientOrigin: origin('CLIENT_ORIGIN'),
  production: process.env.NODE_ENV === 'production',
  imgbbKey: process.env.IMGBB_API_KEY?.trim() || '',
  sslStoreId: process.env.SSLCOMMERZ_STORE_ID?.trim() || '',
  sslStorePassword: process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() || '',
  geminiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || '',
  paymentCallbackOrigin: process.env.PAYMENT_CALLBACK_ORIGIN?.trim() ? origin('PAYMENT_CALLBACK_ORIGIN') : origin('CLIENT_ORIGIN'),
});


