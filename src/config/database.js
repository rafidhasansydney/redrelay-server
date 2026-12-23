import { MongoClient } from 'mongodb';
import { env } from './env.js';

export const mongoClient = new MongoClient(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
export const db = mongoClient.db(env.mongoDb);

export async function connectDatabase() {
  await mongoClient.connect();
  await db.command({ ping: 1 });
  console.log('MongoDB connected.');
}
