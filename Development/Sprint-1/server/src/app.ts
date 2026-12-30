/**
 * Express app setup.
 * Registers middleware and API routes. Kept separate from index.ts
 * so the app can be started on its own or reused.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import pool from './config/db';
import { notFound, errorHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimiter';
import authRoutes from './routes/authRoutes';
import adminRoutes from './routes/adminRoutes';
import profileRoutes from './routes/profileRoutes';
import accessRoutes from './routes/accessRoutes';
import investorRoutes from './routes/investorRoutes';
import documentRoutes from './routes/documentRoutes';
import readinessRoutes from './routes/readinessRoutes';
import programRoutes from './routes/programRoutes';
import applicationRoutes from './routes/applicationRoutes';
import investorNetworkRoutes from './routes/investorNetworkRoutes';
import { checkInvitation } from './controllers/investorNetworkController';
import { getNotifications } from './controllers/applicationController';
import { verifyToken } from './middleware/auth';

const app = express();
// do not tell visitors that the server runs on Express
app.disable('x-powered-by');

// Render puts 3 proxies in front of the app. Without this every visitor
// would have the same address and share one rate limit.
if (process.env.RENDER) {
  app.set('trust proxy', 3);
}

// Security headers, e.g. only our own scripts may run and the site cannot be shown in a frame.
// upgradeInsecureRequests is off so the site also works on http://localhost
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
app.use(generalLimiter);
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// Health check: confirms the server and database are both up
app.get('/api/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/access', accessRoutes);
app.use('/api/startups', investorRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/readiness', readinessRoutes);
app.use('/api/programs', programRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/investor-network', investorNetworkRoutes);
app.get('/api/invitations/:token', checkInvitation);
app.get('/api/notifications', verifyToken, getNotifications);

app.use('/api', notFound);

// In production the built React app is served from client/dist
// (the server is started from the server folder, so client is one level up)
const clientDist = path.join(process.cwd(), '../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

app.use(errorHandler);

export default app;
