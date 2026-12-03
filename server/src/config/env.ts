import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL em falta'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter pelo menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MAX_UPLOAD_MB: z.coerce.number().default(10),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(12).optional(),
  ADMIN_NAME: z.string().default('Administrador'),
  /** Limite do armazenamento gratuito do fornecedor (MB) para os alertas do painel. */
  DB_LIMIT_MB: z.coerce.number().default(500),
  BACKUP_MAX_AGE_DAYS: z.coerce.number().default(7),
});

export const env = schema.parse(process.env);
