import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { ApiError, bodyAs, csvCell, nowIso, parseCsvLine, sha256 } from './lib';
import type { AppEnv } from './types';
import { transactionSchema } from './validation';
const MAX = 10 * 1024 * 1024;
function requireBackups(c: Context<AppEnv>) {
  if (!c.env.BACKUPS)
    throw new ApiError(
      503,
      'Backups ainda não estão habilitados nesta implantação.',
      'Service Unavailable',
    );
  return c.env.BACKUPS;
}
async function snapshot(db: D1Database, userId: string) {
  const [user, accounts, categories, transactions, transfers, budgets, recurringTransactions] =
    await Promise.all([
      db
        .prepare('SELECT id,name,email,currency,timezone FROM users WHERE id=?')
        .bind(userId)
        .first(),
      db
        .prepare(
          'SELECT id,name,type,initial_balance_cents initialBalanceCents,current_balance_cents currentBalanceCents,currency,color,icon,is_active isActive,created_at createdAt,updated_at updatedAt,deleted_at deletedAt FROM accounts WHERE user_id=?',
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          'SELECT id,name,type,parent_category_id parentCategoryId,color,icon,is_default isDefault,is_active isActive,created_at createdAt,updated_at updatedAt,deleted_at deletedAt FROM categories WHERE user_id=?',
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          'SELECT id,account_id accountId,category_id categoryId,description,amount_cents amountCents,transaction_type transactionType,transaction_date transactionDate,due_date dueDate,payment_date paymentDate,status,payment_method paymentMethod,notes,recurring_transaction_id recurringTransactionId,installment_group_id installmentGroupId,installment_number installmentNumber,installment_total installmentTotal,version,created_at createdAt,updated_at updatedAt,deleted_at deletedAt FROM transactions WHERE user_id=?',
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          'SELECT id,source_account_id sourceAccountId,destination_account_id destinationAccountId,amount_cents amountCents,transaction_date transactionDate,description,status,version,created_at createdAt,updated_at updatedAt,deleted_at deletedAt FROM transfers WHERE user_id=?',
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          'SELECT id,category_id categoryId,reference_month referenceMonth,reference_year referenceYear,limit_amount_cents limitAmountCents,alert_percentage alertPercentage,created_at createdAt,updated_at updatedAt FROM budgets WHERE user_id=?',
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          'SELECT id,account_id accountId,category_id categoryId,description,amount_cents amountCents,transaction_type transactionType,frequency,interval,start_date startDate,end_date endDate,next_generation_date nextGenerationDate,is_active isActive,created_at createdAt,updated_at updatedAt FROM recurring_transactions WHERE user_id=?',
        )
        .bind(userId)
        .all(),
    ]);
  if (!user) throw new ApiError(404, 'Usuário não encontrado.', 'Not Found');
  return {
    ...user,
    schemaVersion: 1,
    exportedAt: nowIso(),
    accounts: accounts.results,
    categories: categories.results,
    transactions: transactions.results,
    transfers: transfers.results,
    budgets: budgets.results,
    recurringTransactions: recurringTransactions.results,
  };
}
async function importTx(c: Context<AppEnv>, raw: unknown[]) {
  if (raw.length > 10000)
    throw new ApiError(400, 'A importação excede 10.000 lançamentos.', 'Bad Request');
  const parsed = z.array(transactionSchema).safeParse(raw);
  if (!parsed.success)
    throw new ApiError(400, parsed.error.issues.map((i) => i.message).join(' '), 'Bad Request');
  const [a, cat] = await Promise.all([
      c.env.DB.prepare(
        'SELECT id FROM accounts WHERE user_id=? AND deleted_at IS NULL AND is_active=1',
      )
        .bind(c.get('userId'))
        .all<{ id: string }>(),
      c.env.DB.prepare(
        'SELECT id,type FROM categories WHERE user_id=? AND deleted_at IS NULL AND is_active=1',
      )
        .bind(c.get('userId'))
        .all<{ id: string; type: string }>(),
    ]),
    accounts = new Set(a.results.map((x) => x.id)),
    categories = new Map(cat.results.map((x) => [x.id, x.type]));
  if (parsed.data.some((x) => !accounts.has(x.accountId)))
    throw new ApiError(400, 'A importação referencia uma conta inválida.', 'Bad Request');
  if (parsed.data.some((x) => x.categoryId && categories.get(x.categoryId) !== x.transactionType))
    throw new ApiError(400, 'Uma categoria não corresponde ao tipo do lançamento.', 'Bad Request');
  const now = nowIso(),
    rows = parsed.data.map((x) => ({
      id: crypto.randomUUID(),
      userId: c.get('userId'),
      ...x,
      categoryId: x.categoryId ?? null,
      dueDate: x.dueDate ?? null,
      paymentDate: x.paymentDate ?? null,
      paymentMethod: x.paymentMethod ?? null,
      notes: x.notes ?? null,
      now,
    }));
  if (rows.length)
    await c.env.DB.prepare(
      `INSERT INTO transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,transaction_date,due_date,payment_date,status,payment_method,notes,created_at,updated_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.accountId'),json_extract(value,'$.categoryId'),json_extract(value,'$.description'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionType'),json_extract(value,'$.transactionDate'),json_extract(value,'$.dueDate'),json_extract(value,'$.paymentDate'),json_extract(value,'$.status'),json_extract(value,'$.paymentMethod'),json_extract(value,'$.notes'),json_extract(value,'$.now'),json_extract(value,'$.now') FROM json_each(?)`,
    )
      .bind(JSON.stringify(rows))
      .run();
  return rows.length;
}

export const exportRoutes = new Hono<AppEnv>();
exportRoutes.get(
  '/json',
  async (c) =>
    new Response(JSON.stringify(await snapshot(c.env.DB, c.get('userId')), null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="orbe-dados.json"',
      },
    }),
);
exportRoutes.get('/csv', async (c) => {
  const r = await c.env.DB.prepare(
      `SELECT t.transaction_date date,t.description,t.transaction_type type,t.status,t.amount_cents amountCents,a.name accountName,COALESCE(cat.name,'') categoryName FROM transactions t JOIN accounts a ON a.id=t.account_id LEFT JOIN categories cat ON cat.id=t.category_id WHERE t.user_id=? AND t.deleted_at IS NULL ORDER BY t.transaction_date`,
    )
      .bind(c.get('userId'))
      .all<Record<string, unknown>>(),
    rows = [
      ['data', 'descricao', 'tipo', 'status', 'valor_centavos', 'conta', 'categoria'],
      ...r.results.map((x) => [
        x.date,
        x.description,
        x.type,
        x.status,
        x.amountCents,
        x.accountName,
        x.categoryName,
      ]),
    ];
  return new Response(`\uFEFF${rows.map((x) => x.map(csvCell).join(',')).join('\n')}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="orbe-transacoes.csv"',
    },
  });
});
export const importRoutes = new Hono<AppEnv>();
importRoutes.post('/json', async (c) => {
  if (Number(c.req.header('content-length')) > MAX)
    throw new ApiError(413, 'Arquivo maior que 10 MB.', 'Payload Too Large');
  const x = await bodyAs(c, z.object({ transactions: z.array(z.unknown()) }));
  return c.json({ imported: await importTx(c, x.transactions) });
});
importRoutes.post('/csv', async (c) => {
  const x = await bodyAs(
      c,
      z.object({ csv: z.string().max(MAX), delimiter: z.string().optional() }),
    ),
    delimiter = x.delimiter?.slice(0, 1) || ',',
    lines = x.csv
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(Boolean);
  if (lines.length < 2) throw new ApiError(400, 'CSV sem registros.', 'Bad Request');
  const header = parseCsvLine(lines[0]!, delimiter),
    required = [
      'accountId',
      'description',
      'amountCents',
      'transactionType',
      'transactionDate',
      'status',
    ];
  if (!required.every((k) => header.includes(k)))
    throw new ApiError(400, `Cabeçalhos obrigatórios: ${required.join(', ')}.`, 'Bad Request');
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line, delimiter),
      r = Object.fromEntries(header.map((k, i) => [k, values[i]]));
    return {
      accountId: r.accountId,
      categoryId: r.categoryId || null,
      description: r.description,
      amountCents: Number(r.amountCents),
      transactionType: r.transactionType,
      transactionDate: r.transactionDate,
      status: r.status,
    };
  });
  return c.json({ imported: await importTx(c, rows) });
});

export const backupRoutes = new Hono<AppEnv>();
backupRoutes.get('/', async (c) => {
  requireBackups(c);
  const r = await c.env.DB.prepare(
    'SELECT id,checksum,application_version applicationVersion,status,created_at createdAt FROM backups WHERE user_id=? ORDER BY created_at DESC',
  )
    .bind(c.get('userId'))
    .all();
  return c.json(r.results);
});
backupRoutes.post('/', async (c) => {
  const backups = requireBackups(c);
  const json = JSON.stringify(await snapshot(c.env.DB, c.get('userId')), null, 2),
    checksum = await sha256(json),
    id = crypto.randomUUID(),
    createdAt = nowIso(),
    key = `${c.get('userId')}/${createdAt.replaceAll(':', '-')}-${id}.json`;
  await backups.put(key, json, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { checksum, userId: c.get('userId'), schemaVersion: '1' },
  });
  try {
    await c.env.DB.prepare(
      "INSERT INTO backups(id,user_id,object_key,checksum,database_version,application_version,status,created_at) VALUES(?,?,?,?,'1','1.0.0','COMPLETED',?)",
    )
      .bind(id, c.get('userId'), key, checksum, createdAt)
      .run();
  } catch (e) {
    await backups.delete(key);
    throw e;
  }
  return c.json({ id, checksum, applicationVersion: '1.0.0', status: 'COMPLETED', createdAt }, 201);
});
backupRoutes.post('/:id/restore', async (c) => {
  const backups = requireBackups(c);
  const b = await c.env.DB.prepare(
    "SELECT id,object_key,checksum FROM backups WHERE id=? AND user_id=? AND status IN('COMPLETED','RESTORED')",
  )
    .bind(c.req.param('id'), c.get('userId'))
    .first<{ id: string; object_key: string; checksum: string }>();
  if (!b) throw new ApiError(404, 'Backup não encontrado.', 'Not Found');
  const object = await backups.get(b.object_key);
  if (!object) throw new ApiError(404, 'Arquivo do backup não encontrado.', 'Not Found');
  const json = await object.text();
  if ((await sha256(json)) !== b.checksum)
    throw new ApiError(400, 'O checksum do backup não confere.', 'Bad Request');
  type Data = {
    id: string;
    accounts: Record<string, unknown>[];
    categories: Record<string, unknown>[];
    transactions: Record<string, unknown>[];
    transfers: Record<string, unknown>[];
    budgets: Record<string, unknown>[];
    recurringTransactions: Record<string, unknown>[];
  };
  const data = JSON.parse(json) as Data,
    userId = c.get('userId');
  if (data.id !== userId)
    throw new ApiError(400, 'Backup pertence a outro usuário.', 'Bad Request');
  const withUser = (rows: Record<string, unknown>[]) =>
      JSON.stringify(rows.map((r) => ({ ...r, userId }))),
    stmts: D1PreparedStatement[] = [
      c.env.DB.prepare('DELETE FROM transactions WHERE user_id=?').bind(userId),
      c.env.DB.prepare('DELETE FROM transfers WHERE user_id=?').bind(userId),
      c.env.DB.prepare('DELETE FROM budgets WHERE user_id=?').bind(userId),
      c.env.DB.prepare('DELETE FROM recurring_transactions WHERE user_id=?').bind(userId),
      c.env.DB.prepare('DELETE FROM categories WHERE user_id=?').bind(userId),
      c.env.DB.prepare('DELETE FROM accounts WHERE user_id=?').bind(userId),
      c.env.DB.prepare(
        `INSERT INTO accounts(id,user_id,name,type,initial_balance_cents,current_balance_cents,currency,color,icon,is_active,created_at,updated_at,deleted_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.name'),json_extract(value,'$.type'),json_extract(value,'$.initialBalanceCents'),json_extract(value,'$.currentBalanceCents'),json_extract(value,'$.currency'),json_extract(value,'$.color'),json_extract(value,'$.icon'),json_extract(value,'$.isActive'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt'),json_extract(value,'$.deletedAt') FROM json_each(?)`,
      ).bind(withUser(data.accounts)),
      c.env.DB.prepare(
        `INSERT INTO categories(id,user_id,name,type,parent_category_id,color,icon,is_default,is_active,created_at,updated_at,deleted_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.name'),json_extract(value,'$.type'),json_extract(value,'$.parentCategoryId'),json_extract(value,'$.color'),json_extract(value,'$.icon'),json_extract(value,'$.isDefault'),json_extract(value,'$.isActive'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt'),json_extract(value,'$.deletedAt') FROM json_each(?)`,
      ).bind(withUser(data.categories)),
      c.env.DB.prepare(
        `INSERT INTO recurring_transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,frequency,interval,start_date,end_date,next_generation_date,is_active,created_at,updated_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.accountId'),json_extract(value,'$.categoryId'),json_extract(value,'$.description'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionType'),json_extract(value,'$.frequency'),json_extract(value,'$.interval'),json_extract(value,'$.startDate'),json_extract(value,'$.endDate'),json_extract(value,'$.nextGenerationDate'),json_extract(value,'$.isActive'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt') FROM json_each(?)`,
      ).bind(withUser(data.recurringTransactions)),
      c.env.DB.prepare(
        `INSERT INTO transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,transaction_date,due_date,payment_date,status,payment_method,notes,recurring_transaction_id,installment_group_id,installment_number,installment_total,version,created_at,updated_at,deleted_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.accountId'),json_extract(value,'$.categoryId'),json_extract(value,'$.description'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionType'),json_extract(value,'$.transactionDate'),json_extract(value,'$.dueDate'),json_extract(value,'$.paymentDate'),json_extract(value,'$.status'),json_extract(value,'$.paymentMethod'),json_extract(value,'$.notes'),json_extract(value,'$.recurringTransactionId'),json_extract(value,'$.installmentGroupId'),json_extract(value,'$.installmentNumber'),json_extract(value,'$.installmentTotal'),json_extract(value,'$.version'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt'),json_extract(value,'$.deletedAt') FROM json_each(?)`,
      ).bind(withUser(data.transactions)),
      c.env.DB.prepare(
        `INSERT INTO transfers(id,user_id,source_account_id,destination_account_id,amount_cents,transaction_date,description,status,version,created_at,updated_at,deleted_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.sourceAccountId'),json_extract(value,'$.destinationAccountId'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionDate'),json_extract(value,'$.description'),json_extract(value,'$.status'),json_extract(value,'$.version'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt'),json_extract(value,'$.deletedAt') FROM json_each(?)`,
      ).bind(withUser(data.transfers)),
      c.env.DB.prepare(
        `INSERT INTO budgets(id,user_id,category_id,reference_month,reference_year,limit_amount_cents,alert_percentage,created_at,updated_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.categoryId'),json_extract(value,'$.referenceMonth'),json_extract(value,'$.referenceYear'),json_extract(value,'$.limitAmountCents'),json_extract(value,'$.alertPercentage'),json_extract(value,'$.createdAt'),json_extract(value,'$.updatedAt') FROM json_each(?)`,
      ).bind(withUser(data.budgets)),
      c.env.DB.prepare(
        `UPDATE accounts SET current_balance_cents=(SELECT json_extract(value,'$.currentBalanceCents') FROM json_each(?) WHERE json_extract(value,'$.id')=accounts.id) WHERE user_id=?`,
      ).bind(JSON.stringify(data.accounts), userId),
      c.env.DB.prepare("UPDATE backups SET status='RESTORED' WHERE id=?").bind(b.id),
    ];
  await c.env.DB.batch(stmts);
  return c.json({ message: 'Backup restaurado e checksum validado.' });
});
