import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { toNodeHandler } from 'better-auth/node';
import { env } from './config/env.js';
import { db } from './config/database.js';
import { auth } from './modules/auth/auth.js';
import { userRoutes } from './modules/users/users.routes.js';
import { uploadRoutes } from './modules/uploads/uploads.routes.js';
import { requestRoutes } from './modules/requests/requests.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { fundRoutes } from './modules/funds/funds.routes.js';
import { chatRoutes } from './modules/chat/chat.routes.js';
import { contactRoutes } from './modules/contact/contact.routes.js';
import { errorHandler, notFound } from './middleware/errors.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: env.clientOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Auth consumes its own request body. Mount this before JSON parsing.
app.all('/api/auth/*splat', toNodeHandler(auth));
app.use(express.json({ limit: '128kb' }));

app.get('/', (req, res) => res.json({ service: 'RedRelay API', status: 'running' }));
app.get('/api/health', async (req, res) => {
  await db.command({ ping: 1 });
  res.json({ status: 'ok', database: 'connected' });
});
app.use('/api/users', userRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/funds', fundRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/contact', contactRoutes);
app.use(notFound);
app.use(errorHandler);



