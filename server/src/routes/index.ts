import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.ts';
import { asyncHandler, HttpError } from '../middleware/error.ts';
import { csrf, requireAuth, requirePermission as need } from '../middleware/auth.ts';
import * as auth from '../controllers/auth.ts';
import * as users from '../controllers/users.ts';
import * as imports from '../controllers/imports.ts';
import * as analytics from '../controllers/analytics.ts';
import * as records from '../controllers/records.ts';
import * as config from '../controllers/config.ts';
import * as exp from '../controllers/exports.ts';
import * as admin from '../controllers/admin.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (/\.(xlsx|csv|json)$/i.test(file.originalname) ? cb(null, true) : cb(new HttpError(400, 'Formato de ficheiro não permitido'))),
});
const limiter = (limit: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false });
const h = asyncHandler;

export const api = Router();
api.get('/health', (_q, r) => void r.json({ ok: true }));
api.use(csrf);

// ── autenticação ──
api.post('/auth/login', limiter(20), h(async (q, r) => auth.login(q, r)));
api.post('/auth/reset', limiter(10), h(async (q, r) => auth.resetPassword(q, r)));
api.post('/auth/logout', h(async (q, r) => auth.logout(q, r)));
api.use(requireAuth);
api.get('/auth/me', auth.me);
api.post('/auth/logout-all', h(async (q, r) => auth.logoutAll(q, r)));
api.post('/auth/mfa/setup', h(async (q, r) => auth.mfaSetup(q, r)));
api.post('/auth/mfa/enable', h(async (q, r) => auth.mfaEnable(q, r)));

// ── utilizadores ──
api.get('/users', need('users.manage'), h(async (q, r) => users.listUsers(q, r)));
api.post('/users', need('users.manage'), h(async (q, r) => users.createUser(q, r)));
api.patch('/users/:id', need('users.manage'), h(async (q, r) => users.updateUser(q, r)));
api.post('/users/:id/reset-token', need('users.manage'), h(async (q, r) => auth.issueResetToken(q, r)));

// ── importação, acumulação e reversão de lotes ──
api.post('/imports/preview', need('import'), limiter(60), upload.single('file'), h(async (q, r) => imports.preview(q, r)));
api.post('/imports/:id/confirm', need('import'), h(async (q, r) => imports.confirm(q, r)));
api.post('/imports/:id/cancel', need('import'), h(async (q, r) => imports.cancel(q, r))); // LIMPAR IMPORTAÇÃO (antes de confirmar)
api.get('/imports/:id/revert-plan', need('import.revert'), h(async (q, r) => admin.revertPlan(q, r)));
api.post('/imports/:id/revert', need('import.revert'), h(async (q, r) => admin.revert(q, r))); // REVERTER IMPORTAÇÃO (depois de confirmar)
api.get('/imports', need('history.read'), h(async (q, r) => imports.history(q, r)));
api.get('/imports/:id/errors', need('history.read'), h(async (q, r) => imports.errors(q, r)));
api.get('/records', need('reports.read'), h(async (q, r) => records.listRecords(q, r)));

// ── relatórios ──
for (const p of ['report', 'periods', 'variations', 'routes-info', 'channels', 'top-routes'] as const) {
  const fn = { report: analytics.fullReport, periods: analytics.periods, variations: analytics.variations, 'routes-info': analytics.routesInfo, channels: analytics.channels, 'top-routes': analytics.topRoutes }[p];
  api.get(`/analytics/${p}`, need('reports.read'), h(async (q, r) => fn(q, r)));
}
api.get('/analytics/assistants', need('productivity.read'), h(async (q, r) => analytics.assistants(q, r)));
api.get('/exports/excel', need('export'), h(async (q, r) => exp.excel(q, r)));
api.get('/exports/pdf', need('export'), h(async (q, r) => exp.pdf(q, r)));

// ── configuração ──
api.get('/config/classification', need('reports.read'), h(async (q, r) => config.getClassification(q, r)));
api.put('/config/settings', need('settings.manage'), h(async (q, r) => config.saveSettings(q, r)));
api.put('/config/airports', need('settings.manage'), h(async (q, r) => config.upsertAirport(q, r)));
api.delete('/config/airports/:code', need('settings.manage'), h(async (q, r) => config.deleteAirport(q, r)));
api.put('/config/route-overrides', need('settings.manage'), h(async (q, r) => config.upsertOverride(q, r)));
api.delete('/config/route-overrides/:route', need('settings.manage'), h(async (q, r) => config.deleteOverride(q, r)));
api.get('/config/flights', need('reports.read'), h(async (q, r) => config.listFlights(q, r)));
api.put('/config/flights', need('settings.manage'), h(async (q, r) => config.upsertFlight(q, r)));
api.post('/config/flights/bulk', need('settings.manage'), h(async (q, r) => config.bulkFlights(q, r)));
api.delete('/config/flights/:flightNo', need('settings.manage'), h(async (q, r) => config.deleteFlight(q, r)));
api.get('/config/email', need('reports.read'), h(async (q, r) => config.getEmailSettings(q, r)));
api.put('/config/email', need('export'), h(async (q, r) => config.saveEmailSettings(q, r)));
api.get('/config/unclassified-routes', need('settings.manage'), h(async (q, r) => config.unclassified(q, r)));
api.get('/config/assistant-aliases', need('reports.read'), h(async (q, r) => config.listAliases(q, r)));
api.put('/config/assistant-aliases', need('settings.manage'), h(async (q, r) => config.upsertAlias(q, r)));
api.delete('/config/assistant-aliases/:alias', need('settings.manage'), h(async (q, r) => config.deleteAlias(q, r)));
api.get('/config/header-aliases', need('import'), h(async (q, r) => config.listHeaderAliases(q, r)));
api.post('/config/header-aliases', need('settings.manage'), h(async (q, r) => config.addHeaderAlias(q, r)));
api.delete('/config/header-aliases/:id', need('settings.manage'), h(async (q, r) => config.deleteHeaderAlias(q, r)));

// ── administração: estado, auditoria, backups, eliminação global ──
api.get('/admin/status', need('settings.manage'), h(async (q, r) => admin.status(q, r)));
api.get('/admin/audit', need('audit.read'), h(async (q, r) => admin.auditList(q, r)));
api.get('/admin/backups', need('backups.manage'), h(async (q, r) => admin.backupList(q, r)));
api.post('/admin/backups', need('backups.manage'), limiter(10), h(async (q, r) => admin.backupCreate(q, r)));
api.post('/admin/backups/restore', need('backups.manage'), limiter(5), upload.single('file'), h(async (q, r) => admin.backupRestore(q, r)));
api.post('/admin/purge', need('data.purge'), limiter(5), h(async (q, r) => admin.purge(q, r)));
