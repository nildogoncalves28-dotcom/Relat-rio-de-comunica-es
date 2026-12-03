import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { errorHandler, notFound } from './middleware/error.ts';
import { httpsOnly } from './middleware/auth.ts';
import { api } from './routes/index.ts';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // atrás do proxy HTTPS do fornecedor
  app.use(httpsOnly);
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, hsts: { maxAge: 31_536_000, includeSubDomains: true } }));
  app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true, allowedHeaders: ['Content-Type', 'X-CSRF-Token'] }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
