import express from 'express';
import cors from 'cors';
import { config } from './config/env';
import authRoutes from './routes/auth.routes';
import campaignRoutes from './routes/campaign.routes';
import emailRoutes from './routes/email.routes';
import senderRoutes from './routes/sender.routes';
import { errorHandler } from './middleware/errorHandler';

export const app = express();

app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Public, read-only config the frontend needs to render sensible
// placeholders/labels without hardcoding server-side defaults.
app.get('/api/config', (_req, res) => res.json({ defaultHourlyLimit: config.maxEmailsPerHourPerSender }));

app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/senders', senderRoutes);

app.use(errorHandler);
