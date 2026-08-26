import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import authRouter from './routes/auth';
import usersRouter from './routes/users';
import settingsRouter from './routes/settings';
import propertiesRouter from './routes/properties';
import ticketsRouter from './routes/tickets';
import tenanciesRouter from './routes/tenancies';
import contractsRouter from './routes/contracts';
import loansRouter from './routes/loans';
import taxesRouter from './routes/taxes';
import transactionsRouter from './routes/transactions';
import documentsRouter from './routes/documents';
import reportsRouter from './routes/reports';
import adminRouter from './routes/admin';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const PORT = process.env.PORT ?? 4000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/properties', propertiesRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/tenancies', tenanciesRouter);
app.use('/api/contracts', contractsRouter);
app.use('/api/loans', loansRouter);
app.use('/api/taxes', taxesRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/admin', adminRouter);

// Uploads ausliefern (lokale Entwicklung; in Produktion via nginx)
app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR ?? './uploads')));

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Backend läuft auf Port ${PORT}`);
});
