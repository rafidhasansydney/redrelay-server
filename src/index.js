import { app } from './app.js';
import { connectDatabase, mongoClient } from './config/database.js';
import { env } from './config/env.js';

try {
  await connectDatabase();
  const server = app.listen(env.port, () => console.log('RedRelay API listening on port ' + env.port));
  const shutdown = () => server.close(async () => {
    await mongoClient.close();
    process.exit(0);
  });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error('Server startup failed:', error.name);
  await mongoClient.close().catch(() => {});
  process.exitCode = 1;
}
