import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError, bodyAs, nowIso, timingSafeEqual } from './lib';
import type { AppEnv, Bindings, PluggyWebhookEvent } from './types';
const PLUGGY_API_URL = 'https://api.pluggy.ai';

type PluggyItem = {
  id: string;
  status: string;
  clientUserId?: string | null;
  connector?: { id?: number | null } | null;
  [key: string]: unknown;
};

type PluggyAuthResponse = { apiKey?: string };
type PluggyConnectTokenResponse = { accessToken?: string };
type PluggyAccount = {
  id: string;
  type?: string;
  subtype?: string | null;
  name?: string | null;
  marketingName?: string | null;
  balance?: number | null;
  currencyCode?: string | null;
};
type PluggyTransaction = {
  id: string;
  accountId: string;
  description?: string | null;
  amount?: number | null;
  date: string;
  type?: string | null;
  status?: string | null;
  currencyCode?: string | null;
  category?: string | null;
};
type PluggyCollection<T> = { results?: T[]; next?: string | null } | T[];
type PluggyItemOwner = {
  user_id: string | null;
  owner_active: number | null;
  owner_deleted_at: string | null;
};

const schema = z
  .object({
    event: z.enum(['item/created', 'item/updated', 'item/error']),
    eventId: z.string().min(1).max(200),
    itemId: z.string().uuid(),
    clientUserId: z.string().uuid(),
    error: z.object({ code: z.string().optional(), message: z.string().optional() }).optional(),
  })
  .passthrough();
function assertConfigured(env: Bindings) {
  if (!env.CLIENT_ID || !env.CLIENT_SECRET)
    throw new ApiError(
      503,
      'Integração com a Pluggy não configurada. Cadastre CLIENT_ID e CLIENT_SECRET como secrets do Worker.',
      'Service Unavailable',
    );
}

async function pluggyJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    return {} as T;
  }
}

async function requestPluggy(input: string, init: RequestInit) {
  try {
    return await fetch(`${PLUGGY_API_URL}${input}`, init);
  } catch {
    throw new ApiError(
      502,
      'Não foi possível comunicar com a Pluggy. Tente novamente.',
      'Bad Gateway',
    );
  }
}

async function requestPluggyWithKey(input: string, apiKey: string, init: RequestInit = {}) {
  return requestPluggy(input, {
    ...init,
    headers: { ...(init.headers ?? {}), 'X-API-KEY': apiKey },
  });
}

async function getApiKey(env: Bindings) {
  assertConfigured(env);
  const response = await requestPluggy('/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: env.CLIENT_ID,
      clientSecret: env.CLIENT_SECRET,
      nonExpiring: false,
    }),
  });
  if (!response.ok) {
    console.error(
      JSON.stringify({ level: 'error', event: 'pluggy_auth_failed', status: response.status }),
    );
    throw new ApiError(
      502,
      'Não foi possível autenticar na Pluggy. Verifique CLIENT_ID e CLIENT_SECRET.',
      'Bad Gateway',
    );
  }
  const payload = await pluggyJson<PluggyAuthResponse>(response);
  if (!payload.apiKey)
    throw new ApiError(502, 'A Pluggy não retornou uma API Key válida.', 'Bad Gateway');
  return payload.apiKey;
}

async function createConnectToken(
  env: Bindings,
  options: { clientUserId: string; webhookUrl: string; avoidDuplicates: boolean },
) {
  const apiKey = await getApiKey(env);
  const response = await requestPluggy('/connect_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ options }),
  });
  if (!response.ok) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'pluggy_connect_token_failed',
        status: response.status,
      }),
    );
    throw new ApiError(502, 'A Pluggy não criou o Connect Token.', 'Bad Gateway');
  }
  const payload = await pluggyJson<PluggyConnectTokenResponse>(response);
  if (!payload.accessToken)
    throw new ApiError(502, 'A Pluggy não retornou um Connect Token válido.', 'Bad Gateway');
  return payload.accessToken;
}

async function fetchItem(
  env: Bindings,
  itemId: string,
  providedApiKey?: string,
): Promise<PluggyItem> {
  const apiKey = providedApiKey ?? (await getApiKey(env));
  const response = await requestPluggyWithKey(`/items/${encodeURIComponent(itemId)}`, apiKey);
  if (!response.ok) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'pluggy_item_fetch_failed',
        status: response.status,
      }),
    );
    throw new ApiError(502, 'Não foi possível consultar o item na Pluggy.', 'Bad Gateway');
  }
  const item = await pluggyJson<PluggyItem>(response);
  if (!item.id || !item.status)
    throw new ApiError(502, 'A Pluggy retornou um item inválido.', 'Bad Gateway');
  return item;
}

function collectionResults<T>(payload: PluggyCollection<T>) {
  return Array.isArray(payload) ? payload : (payload.results ?? []);
}

async function fetchAccounts(itemId: string, apiKey: string) {
  const response = await requestPluggyWithKey(
    `/accounts?itemId=${encodeURIComponent(itemId)}`,
    apiKey,
  );
  if (!response.ok)
    throw new ApiError(502, 'Não foi possível consultar as contas no Meu Pluggy.', 'Bad Gateway');
  return collectionResults(await pluggyJson<PluggyCollection<PluggyAccount>>(response));
}

function nextTransactionsPath(next: string | null | undefined) {
  if (!next) return null;
  if (next.startsWith('http')) {
    const url = new URL(next);
    return `${url.pathname}${url.search}`;
  }
  return next.startsWith('?') ? `/v2/transactions${next}` : next;
}

async function assertItemTenant(db: D1Database, itemId: string, tenantId: string) {
  const owner = await db
    .prepare(
      `SELECT p.user_id,u.is_active owner_active,u.deleted_at owner_deleted_at
       FROM pluggy_items p LEFT JOIN users u ON u.id=p.user_id WHERE p.item_id=?`,
    )
    .bind(itemId)
    .first<PluggyItemOwner>();
  if (
    owner?.user_id &&
    owner.user_id !== tenantId &&
    owner.owner_active === 1 &&
    !owner.owner_deleted_at
  )
    throw new ApiError(403, 'Este banco já está associado a outro tenant.', 'Forbidden');
}

async function fetchTransactions(accountId: string, apiKey: string) {
  const transactions: PluggyTransaction[] = [];
  let path: string | null = `/v2/transactions?accountId=${encodeURIComponent(accountId)}`;
  let pages = 0;
  while (path && pages < 50) {
    const response = await requestPluggyWithKey(path, apiKey);
    if (!response.ok)
      throw new ApiError(
        502,
        'Não foi possível consultar as transações no Meu Pluggy.',
        'Bad Gateway',
      );
    const payload = await pluggyJson<PluggyCollection<PluggyTransaction>>(response);
    transactions.push(...collectionResults(payload));
    path = Array.isArray(payload) ? null : nextTransactionsPath(payload.next);
    pages += 1;
  }
  return transactions;
}

function cents(value: number | null | undefined) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.abs(value as number) * 100);
}

function dateOnly(value: string) {
  return value.slice(0, 10);
}

function localAccountType(account: PluggyAccount) {
  const value = `${account.type ?? ''} ${account.subtype ?? ''}`.toUpperCase();
  if (value.includes('CREDIT')) return 'CREDIT_CARD';
  if (value.includes('INVEST')) return 'INVESTMENT';
  if (value.includes('SAV')) return 'SAVINGS';
  return 'CHECKING';
}

async function syncAccounts(
  db: D1Database,
  accounts: PluggyAccount[],
  tenantId: string,
  now: string,
) {
  const links = new Map<string, { accountId: string; balanceCents: number }>();
  for (const external of accounts) {
    const existing = await db
      .prepare(
        'SELECT account_id accountId FROM pluggy_account_links WHERE user_id=? AND pluggy_account_id=?',
      )
      .bind(tenantId, external.id)
      .first<{ accountId: string }>();
    const accountId = existing?.accountId ?? crypto.randomUUID();
    const name = (external.marketingName ?? external.name ?? 'Conta Pluggy').trim().slice(0, 100);
    const type = localAccountType(external);
    const currency = (external.currencyCode ?? 'BRL').slice(0, 3).toUpperCase();
    const balanceCents = cents(external.balance);
    const statements = existing
      ? [
          db
            .prepare(
              'UPDATE accounts SET name=?,type=?,current_balance_cents=?,currency=?,is_active=1,deleted_at=NULL,updated_at=? WHERE id=? AND user_id=?',
            )
            .bind(name || 'Conta Pluggy', type, balanceCents, currency, now, accountId, tenantId),
          db
            .prepare(
              'UPDATE pluggy_account_links SET item_id=?,updated_at=? WHERE user_id=? AND pluggy_account_id=?',
            )
            .bind(external.id, now, tenantId, external.id),
        ]
      : [
          db
            .prepare(
              'INSERT INTO accounts(id,user_id,name,type,initial_balance_cents,current_balance_cents,currency,is_active,created_at,updated_at) VALUES(?,?,?,?,0,?,?,1,?,?)',
            )
            .bind(
              accountId,
              tenantId,
              name || 'Conta Pluggy',
              type,
              balanceCents,
              currency,
              now,
              now,
            ),
          db
            .prepare(
              'INSERT INTO pluggy_account_links(id,user_id,item_id,pluggy_account_id,account_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
            )
            .bind(crypto.randomUUID(), tenantId, external.id, external.id, accountId, now, now),
        ];
    await db.batch(statements);
    links.set(external.id, { accountId, balanceCents });
  }
  return links;
}

async function syncTransactions(
  db: D1Database,
  transactions: PluggyTransaction[],
  accountLinks: Map<string, { accountId: string; balanceCents: number }>,
  tenantId: string,
  now: string,
) {
  const existingRows = await db
    .prepare(
      'SELECT pluggy_transaction_id pluggyTransactionId,transaction_id transactionId FROM pluggy_transaction_links WHERE user_id=?',
    )
    .bind(tenantId)
    .all<{ pluggyTransactionId: string; transactionId: string }>();
  const existingLinks = new Map(
    existingRows.results.map((row) => [row.pluggyTransactionId, row.transactionId]),
  );
  const seenTransactionIds = new Set<string>();
  const statements: D1PreparedStatement[] = [];
  let imported = 0;
  for (const external of transactions) {
    const account = accountLinks.get(external.accountId);
    const amountCents = cents(external.amount);
    if (!account || !external.id || !external.date || amountCents < 1) continue;
    if (seenTransactionIds.has(external.id)) continue;
    seenTransactionIds.add(external.id);
    const transactionType = external.type?.toUpperCase() === 'CREDIT' ? 'INCOME' : 'EXPENSE';
    const status = external.status?.toUpperCase() === 'PENDING' ? 'PENDING' : 'PAID';
    const transactionDate = dateOnly(external.date);
    const description = (external.description ?? 'Movimentação Pluggy').trim().slice(0, 160);
    const existingTransactionId = existingLinks.get(external.id);
    if (existingTransactionId) {
      statements.push(
        db
          .prepare(
            `UPDATE transactions SET account_id=?,description=?,amount_cents=?,transaction_type=?,transaction_date=?,payment_date=?,status=?,payment_method=?,version=version+1,updated_at=?,deleted_at=NULL WHERE id=? AND user_id=?`,
          )
          .bind(
            account.accountId,
            description || 'Movimentação Pluggy',
            amountCents,
            transactionType,
            transactionDate,
            status === 'PAID' ? transactionDate : null,
            status,
            'Pluggy',
            now,
            existingTransactionId,
            tenantId,
          ),
      );
      statements.push(
        db
          .prepare(
            'UPDATE pluggy_transaction_links SET pluggy_account_id=?,updated_at=? WHERE user_id=? AND pluggy_transaction_id=?',
          )
          .bind(external.accountId, now, tenantId, external.id),
      );
    } else {
      const transactionId = crypto.randomUUID();
      existingLinks.set(external.id, transactionId);
      statements.push(
        db
          .prepare(
            `INSERT INTO transactions(id,user_id,account_id,description,amount_cents,transaction_type,transaction_date,payment_date,status,payment_method,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .bind(
            transactionId,
            tenantId,
            account.accountId,
            description || 'Movimentação Pluggy',
            amountCents,
            transactionType,
            transactionDate,
            status === 'PAID' ? transactionDate : null,
            status,
            'Pluggy',
            now,
            now,
          ),
      );
      statements.push(
        db
          .prepare(
            'INSERT INTO pluggy_transaction_links(id,user_id,pluggy_transaction_id,pluggy_account_id,transaction_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
          )
          .bind(
            crypto.randomUUID(),
            tenantId,
            external.id,
            external.accountId,
            transactionId,
            now,
            now,
          ),
      );
    }
    imported += 1;
    if (statements.length >= 80) {
      await db.batch(statements.splice(0));
    }
  }
  if (statements.length) await db.batch(statements);
  return imported;
}

async function syncPluggyItem(db: D1Database, env: Bindings, itemId: string, tenantId: string) {
  await assertItemTenant(db, itemId, tenantId);
  const apiKey = await getApiKey(env);
  const item = await fetchItem(env, itemId, apiKey);
  await saveItem(db, item, tenantId, `meu-pluggy-${crypto.randomUUID()}`);
  const accounts = await fetchAccounts(itemId, apiKey);
  const now = nowIso();
  const accountLinks = await syncAccounts(db, accounts, tenantId, now);
  const transactions = (
    await Promise.all(accounts.map((account) => fetchTransactions(account.id, apiKey)))
  ).flat();
  const transactionsImported = await syncTransactions(
    db,
    transactions,
    accountLinks,
    tenantId,
    now,
  );
  for (const account of accountLinks.values())
    await db
      .prepare('UPDATE accounts SET current_balance_cents=?,updated_at=? WHERE id=? AND user_id=?')
      .bind(account.balanceCents, now, account.accountId, tenantId)
      .run();
  return {
    itemId: item.id,
    status: item.status,
    connectorId: item.connector?.id ?? null,
    accountsImported: accounts.length,
    transactionsImported,
  };
}

export const pluggyRoutes = new Hono<AppEnv>();
pluggyRoutes.post('/connect-token', async (c) => {
  const accessToken = await createConnectToken(c.env, {
    clientUserId: c.get('tenantId'),
    webhookUrl: new URL('/api/v1/webhooks/pluggy', c.req.url).toString(),
    avoidDuplicates: true,
  });
  return c.json({ accessToken });
});

async function saveItem(db: D1Database, item: PluggyItem, tenantId: string, eventId: string) {
  await assertItemTenant(db, item.id, tenantId);
  if (item.clientUserId && item.clientUserId !== tenantId)
    throw new ApiError(403, 'O item Pluggy não pertence ao tenant atual.', 'Forbidden');

  await db
    .prepare(
      `INSERT INTO pluggy_items(item_id,user_id,status,connector_id,last_event_id,raw_data,updated_at)
       VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(item_id) DO UPDATE SET
         user_id=excluded.user_id,
         status=excluded.status,
         connector_id=excluded.connector_id,
         last_event_id=excluded.last_event_id,
         raw_data=excluded.raw_data,
         updated_at=excluded.updated_at
       WHERE pluggy_items.user_id=excluded.user_id
          OR NOT EXISTS (
            SELECT 1 FROM users
            WHERE users.id=pluggy_items.user_id
              AND users.is_active=1
              AND users.deleted_at IS NULL
          )`,
    )
    .bind(
      item.id,
      tenantId,
      item.status,
      item.connector?.id ?? null,
      eventId,
      JSON.stringify(item),
      nowIso(),
    )
    .run();
}

export const pluggyItemRoutes = new Hono<AppEnv>();
pluggyItemRoutes.get('/items', async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT item_id itemId,status,connector_id connectorId,updated_at updatedAt
     FROM pluggy_items WHERE user_id=? ORDER BY updated_at DESC`,
  )
    .bind(c.get('tenantId'))
    .all();
  return c.json(result.results);
});

pluggyItemRoutes.post('/items', async (c) => {
  const input = await bodyAs(c, z.object({ itemId: z.string().uuid() }));
  const item = await fetchItem(c.env, input.itemId);
  await saveItem(c.env.DB, item, c.get('tenantId'), `client-${crypto.randomUUID()}`);
  return c.json({
    itemId: item.id,
    status: item.status,
    connectorId: item.connector?.id ?? null,
  });
});

pluggyItemRoutes.post('/items/sync', async (c) => {
  const input = await bodyAs(c, z.object({ itemId: z.string().uuid() }));
  return c.json(await syncPluggyItem(c.env.DB, c.env, input.itemId, c.get('tenantId')));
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
    user = await c.env.DB.prepare(
      'SELECT id FROM users WHERE id=? AND is_active=1 AND deleted_at IS NULL',
    )
      .bind(event.clientUserId)
      .first<{ id: string }>();
  if (!user)
    throw new ApiError(
      400,
      'O clientUserId da Pluggy não corresponde a um tenant ativo.',
      'Bad Request',
    );
  await assertItemTenant(c.env.DB, event.itemId, event.clientUserId);
  const r = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO pluggy_webhook_events(event_id,user_id,event_name,item_id,payload,status,received_at) VALUES(?,?,?,?,?,'QUEUED',?)",
  )
    .bind(
      event.eventId,
      event.clientUserId,
      event.event,
      event.itemId,
      JSON.stringify(event),
      nowIso(),
    )
    .run();
  if (r.meta.changes) await c.env.PLUGGY_EVENTS.send(event);
  console.info(
    JSON.stringify({
      level: 'info',
      event: 'pluggy_webhook_received',
      webhookEvent: event.event,
      eventId: event.eventId,
      tenantId: event.clientUserId,
      duplicate: !r.meta.changes,
    }),
  );
  return c.json({ received: true });
});
export async function processPluggyQueue(batch: MessageBatch<PluggyWebhookEvent>, env: Bindings) {
  try {
    assertConfigured(env);
  } catch (e) {
    for (const m of batch.messages) m.retry();
    throw e;
  }
  for (const m of batch.messages) {
    const e = m.body;
    try {
      const item = await fetchItem(env, e.itemId);
      await saveItem(env.DB, item, e.clientUserId, e.eventId);
      await env.DB.prepare(
        "UPDATE pluggy_webhook_events SET status='PROCESSED',processed_at=?,error_message=NULL WHERE event_id=? AND user_id=?",
      )
        .bind(nowIso(), e.eventId, e.clientUserId)
        .run();
      m.ack();
    } catch (error) {
      await env.DB.prepare(
        "UPDATE pluggy_webhook_events SET status='FAILED',error_message=? WHERE event_id=? AND user_id=?",
      )
        .bind(
          error instanceof Error ? error.message.slice(0, 500) : 'Erro desconhecido',
          e.eventId,
          e.clientUserId,
        )
        .run();
      m.retry();
    }
  }
}
