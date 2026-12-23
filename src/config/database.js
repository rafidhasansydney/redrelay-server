import { MongoClient } from 'mongodb';
import { env } from './env.js';

if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || /[?&](?:tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames)=true(?:&|$)|[?&](?:tls|ssl)=false(?:&|$)/i.test(env.mongoUri)) {
  throw new Error('Insecure MongoDB TLS configuration is not permitted.');
}
export const mongoClient = new MongoClient(env.mongoUri, { tls: true, serverSelectionTimeoutMS: 15000 });
export const db = mongoClient.db(env.mongoDb);

export async function connectDatabase() {
  await mongoClient.connect();
  await db.command({ ping: 1 });
  console.log('MongoDB connected.');
}
