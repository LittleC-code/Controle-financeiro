import { Hono } from 'hono';
import { PluggyClient } from 'pluggy-sdk';
import { z } from 'zod';
import { ApiError, bodyAs, nowIso, timingSafeEqual } from './lib';
import type { AppEnv, Bindings, PluggyWebhookEvent } from './types';
const schema = z
  .object({
    event: z.enum(['item/created', 'item/updated', 'item/error']),
    eventId: z.string().min(1).max(200),
    itemId: z.string().min(1).max(200),
    error: z.object({ code: z.string().optional(), message: z.string().optional() }).optional(),
  })
  .passthrough();
function client(env: Bindings) {
  if (!env.CLIENT_ID || !env.CLIENT_SECRET)
    throw new ApiError(
      503,
      'Integração com a Pluggy não configurada. Cadastre CLIENT_ID e CLIENT_SECRET como secrets do Worker.',
      'Service Unavailable',
    );
  return new PluggyClient({ clientId: env.CLIENT_ID, clientSecret: env.CLIENT_SECRET });
}
export const pluggyRoutes = new Hono<AppEnv>();
pluggyRoutes.post('/connect-token', async (c) => {
  const token = await client(c.env).createConnectToken(undefined, {
    clientUserId: c.get('userId'),
  });
  return c.json({ accessToken: token.accessToken });
});
export const pluggyWebhookRoutes = new Hono<AppEnv>();
pluggyWebhookRoutes.post('/', async (c) => {
  if (!c.env.PLUGGY_WEBHOOK_SECRET)
    throw new ApiError(503, 'Webhook da Pluggy não configurado.', 'Service Unavailable');
  if (
    !timingSafeEqual(c.req.header('Authorization') ?? '', `Bearer ${c.env.PLUGGY_WEBHOOK_SECRET}`)
  )
    throw new ApiError(401, 'Credencial do webhook da Pluggy inválida.', 'Unauthorized');
  const event = (await bodyAs(c, schema)) as PluggyWebhookEvent,
    r = await c.env.DB.prepare(
      "INSERT OR IGNORE INTO pluggy_webhook_events(event_id,event_name,item_id,payload,status,received_at) VALUES(?,?,?,?,'QUEUED',?)",
    )
      .bind(event.eventId, event.event, event.itemId, JSON.stringify(event), nowIso())
      .run();
  if (r.meta.changes) await c.env.PLUGGY_EVENTS.send(event);
  console.info(
    JSON.stringify({
      level: 'info',
      event: 'pluggy_webhook_received',
      webhookEvent: event.event,
      eventId: event.eventId,
      duplicate: !r.meta.changes,
    }),
  );
  return c.json({ received: true });
});
export async function processPluggyQueue(batch: MessageBatch<PluggyWebhookEvent>, env: Bindings) {
  let pluggy: PluggyClient;
  try {
    pluggy = client(env);
  } catch (e) {
    for (const m of batch.messages) m.retry();
    throw e;
  }
  for (const m of batch.messages) {
    const e = m.body;
    try {
      const item = await pluggy.fetchItem(e.itemId),
        raw = JSON.stringify(item),
        now = nowIso();
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO pluggy_items(item_id,status,connector_id,last_event_id,raw_data,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(item_id) DO UPDATE SET status=excluded.status,connector_id=excluded.connector_id,last_event_id=excluded.last_event_id,raw_data=excluded.raw_data,updated_at=excluded.updated_at`,
        ).bind(item.id, item.status, item.connector?.id ?? null, e.eventId, raw, now),
        env.DB.prepare(
          "UPDATE pluggy_webhook_events SET status='PROCESSED',processed_at=?,error_message=NULL WHERE event_id=?",
        ).bind(now, e.eventId),
      ]);
      m.ack();
    } catch (error) {
      await env.DB.prepare(
        "UPDATE pluggy_webhook_events SET status='FAILED',error_message=? WHERE event_id=?",
      )
        .bind(error instanceof Error ? error.message.slice(0, 500) : 'Erro desconhecido', e.eventId)
        .run();
      m.retry();
    }
  }
}
