import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { authRoutes, requireAuth, userRoutes } from './auth';
import {
  accountRoutes,
  budgetRoutes,
  categoryRoutes,
  recurringRoutes,
  transactionRoutes,
  transferRoutes,
} from './finance';
import { ApiError, jsonError } from './lib';
import { backupRoutes, exportRoutes, importRoutes } from './portability';
import { pluggyItemRoutes, pluggyRoutes, pluggyWebhookRoutes, processPluggyQueue } from './pluggy';
import { reportRoutes } from './reports';
import type { AppEnv, Bindings, PluggyWebhookEvent } from './types';
const app = new Hono<AppEnv>();
app.use('*', secureHeaders());
app.use('*', async (c, next) => {
  c.set('requestId', c.req.header('cf-ray') ?? crypto.randomUUID());
  c.header('X-Request-Id', c.get('requestId'));
  await next();
});
app.use('/api/v1/*', async (c, next) => {
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method) &&
    !c.req.path.endsWith('/webhooks/pluggy')
  ) {
    const origin = c.req.header('Origin');
    if (
      c.req.header('Sec-Fetch-Site') === 'cross-site' ||
      (origin && new URL(origin).host !== new URL(c.req.url).host)
    )
      throw new ApiError(403, 'Origem não permitida.', 'Forbidden');
  }
  await next();
});
app.get('/api/v1/health', (c) => c.json({ status: 'ok', platform: 'cloudflare-workers' }));
app.get('/api/v1/health/database', async (c) => {
  const r = await c.env.DB.prepare('SELECT 1 ok').first<{ ok: number }>();
  return c.json({ status: r?.ok === 1 ? 'ok' : 'error', database: 'd1' });
});
app.route('/api/v1/auth', authRoutes);
app.route('/api/v1/webhooks/pluggy', pluggyWebhookRoutes);
const api = new Hono<AppEnv>();
api.use('*', requireAuth);
api.route('/users', userRoutes);
api.route('/accounts', accountRoutes);
api.route('/categories', categoryRoutes);
api.route('/transactions', transactionRoutes);
api.route('/transfers', transferRoutes);
api.route('/budgets', budgetRoutes);
api.route('/recurring-transactions', recurringRoutes);
api.route('/reports', reportRoutes);
api.route('/exports', exportRoutes);
api.route('/imports', importRoutes);
api.route('/backups', backupRoutes);
api.route('/pluggy', pluggyItemRoutes);
api.route('/', pluggyRoutes);
app.route('/api/v1', api);
app.notFound((c) =>
  c.json({ statusCode: 404, message: 'Rota não encontrada.', requestId: c.get('requestId') }, 404),
);
app.onError((e, c) => jsonError(c, e));
export default { fetch: app.fetch, queue: processPluggyQueue } satisfies ExportedHandler<
  Bindings,
  PluggyWebhookEvent
>;
