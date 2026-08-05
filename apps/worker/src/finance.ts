import { Hono } from 'hono';
import {
  ApiError,
  addDate,
  assertChanges,
  bodyAs,
  dateOnly,
  nowIso,
  sha256,
  toBoolean,
} from './lib';
import type { AppEnv } from './types';
import {
  accountSchema,
  accountUpdateSchema,
  budgetSchema,
  budgetUpdateSchema,
  categorySchema,
  categoryUpdateSchema,
  recurringSchema,
  recurringUpdateSchema,
  transactionSchema,
  transactionUpdateSchema,
  transferSchema,
  transferUpdateSchema,
} from './validation';

const ACCOUNT = `SELECT id,name,type,initial_balance_cents initialBalanceCents,current_balance_cents currentBalanceCents,
 currency,color,icon,is_active isActive,created_at createdAt,updated_at updatedAt FROM accounts`;
const CATEGORY = `SELECT id,name,type,parent_category_id parentCategoryId,color,icon,is_default isDefault,is_active isActive,
 created_at createdAt,updated_at updatedAt FROM categories`;
const TX = `SELECT t.id,t.account_id accountId,t.category_id categoryId,t.description,t.amount_cents amountCents,
 t.transaction_type transactionType,t.transaction_date transactionDate,t.due_date dueDate,t.payment_date paymentDate,
 t.status,t.payment_method paymentMethod,t.notes,t.recurring_transaction_id recurringTransactionId,
 t.installment_group_id installmentGroupId,t.installment_number installmentNumber,t.installment_total installmentTotal,
 t.version,t.created_at createdAt,t.updated_at updatedAt,t.deleted_at deletedAt,
 a.id account__id,a.name account__name,a.color account__color,
 cat.id category__id,cat.name category__name,cat.color category__color
 FROM transactions t JOIN accounts a ON a.id=t.account_id LEFT JOIN categories cat ON cat.id=t.category_id`;
type Joined = Record<string, unknown> & {
  account__id: string;
  account__name: string;
  account__color: string | null;
  category__id: string | null;
  category__name: string | null;
  category__color: string | null;
};
function txJson(row: Joined) {
  const {
    account__id,
    account__name,
    account__color,
    category__id,
    category__name,
    category__color,
    ...tx
  } = row;
  return {
    ...tx,
    account: { id: account__id, name: account__name, color: account__color },
    category: category__id
      ? { id: category__id, name: category__name, color: category__color }
      : null,
  };
}
async function getTx(db: D1Database, userId: string, id: string, deleted = false) {
  const row = await db
    .prepare(`${TX} WHERE t.id=? AND t.user_id=? ${deleted ? '' : 'AND t.deleted_at IS NULL'}`)
    .bind(id, userId)
    .first<Joined>();
  if (!row) throw new ApiError(404, 'Lançamento não encontrado.', 'Not Found');
  return txJson(row);
}
async function relations(
  db: D1Database,
  userId: string,
  accountId: string,
  categoryId: string | null | undefined,
  type: string,
) {
  if (
    !(await db
      .prepare(
        'SELECT id FROM accounts WHERE id=? AND user_id=? AND deleted_at IS NULL AND is_active=1',
      )
      .bind(accountId, userId)
      .first())
  )
    throw new ApiError(400, 'Conta inválida.', 'Bad Request');
  if (
    categoryId &&
    !(await db
      .prepare(
        'SELECT id FROM categories WHERE id=? AND user_id=? AND type=? AND deleted_at IS NULL AND is_active=1',
      )
      .bind(categoryId, userId, type)
      .first())
  )
    throw new ApiError(400, 'Categoria inválida para este tipo de lançamento.', 'Bad Request');
}
function addMonths(date: string, months: number) {
  const copy = new Date(`${date.slice(0, 10)}T00:00:00.000Z`),
    day = copy.getUTCDate();
  copy.setUTCDate(1);
  copy.setUTCMonth(copy.getUTCMonth() + months);
  copy.setUTCDate(
    Math.min(
      day,
      new Date(Date.UTC(copy.getUTCFullYear(), copy.getUTCMonth() + 1, 0)).getUTCDate(),
    ),
  );
  return copy.toISOString().slice(0, 10);
}

export const accountRoutes = new Hono<AppEnv>();
accountRoutes.get('/', async (c) => {
  const r = await c.env.DB.prepare(
    `${ACCOUNT} WHERE user_id=? AND deleted_at IS NULL ORDER BY created_at`,
  )
    .bind(c.get('userId'))
    .all<Record<string, unknown>>();
  return c.json(r.results.map((x) => toBoolean(x, ['isActive'])));
});
accountRoutes.post('/', async (c) => {
  const x = await bodyAs(c, accountSchema),
    id = crypto.randomUUID(),
    now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO accounts(id,user_id,name,type,initial_balance_cents,current_balance_cents,currency,color,icon,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
  )
    .bind(
      id,
      c.get('userId'),
      x.name,
      x.type,
      x.initialBalanceCents,
      x.initialBalanceCents,
      x.currency ?? 'BRL',
      x.color ?? null,
      x.icon ?? null,
      now,
      now,
    )
    .run();
  return c.json(
    toBoolean(
      (await c.env.DB.prepare(`${ACCOUNT} WHERE id=?`).bind(id).first<Record<string, unknown>>())!,
      ['isActive'],
    ),
    201,
  );
});
accountRoutes.get('/:id', async (c) => {
  const r = await c.env.DB.prepare(`${ACCOUNT} WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(c.req.param('id'), c.get('userId'))
    .first<Record<string, unknown>>();
  if (!r) throw new ApiError(404, 'Conta não encontrada.', 'Not Found');
  return c.json(toBoolean(r, ['isActive']));
});
accountRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, accountUpdateSchema),
    id = c.req.param('id');
  const r = await c.env.DB.prepare(`${ACCOUNT} WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(id, c.get('userId'))
    .first<Record<string, unknown>>();
  if (!r) throw new ApiError(404, 'Conta não encontrada.', 'Not Found');
  await c.env.DB.prepare(
    'UPDATE accounts SET name=?,type=?,color=?,icon=?,is_active=?,updated_at=? WHERE id=? AND user_id=?',
  )
    .bind(
      x.name ?? r.name,
      x.type ?? r.type,
      x.color ?? r.color,
      x.icon ?? r.icon,
      x.isActive === undefined ? r.isActive : Number(x.isActive),
      nowIso(),
      id,
      c.get('userId'),
    )
    .run();
  return c.json(
    toBoolean(
      (await c.env.DB.prepare(`${ACCOUNT} WHERE id=?`).bind(id).first<Record<string, unknown>>())!,
      ['isActive'],
    ),
  );
});
accountRoutes.delete('/:id', async (c) => {
  const now = nowIso(),
    r = await c.env.DB.prepare(
      'UPDATE accounts SET is_active=0,deleted_at=?,updated_at=? WHERE id=? AND user_id=? AND deleted_at IS NULL',
    )
      .bind(now, now, c.req.param('id'), c.get('userId'))
      .run();
  assertChanges(r, 'Conta não encontrada.');
  return c.json({ message: 'Conta excluída.' });
});

export const categoryRoutes = new Hono<AppEnv>();
categoryRoutes.get('/', async (c) => {
  const r = await c.env.DB.prepare(
    `${CATEGORY} WHERE user_id=? AND deleted_at IS NULL ORDER BY type,name`,
  )
    .bind(c.get('userId'))
    .all<Record<string, unknown>>();
  return c.json(r.results.map((x) => toBoolean(x, ['isDefault', 'isActive'])));
});
categoryRoutes.post('/', async (c) => {
  const x = await bodyAs(c, categorySchema);
  if (
    x.parentCategoryId &&
    !(await c.env.DB.prepare(
      'SELECT id FROM categories WHERE id=? AND user_id=? AND type=? AND deleted_at IS NULL',
    )
      .bind(x.parentCategoryId, c.get('userId'), x.type)
      .first())
  )
    throw new ApiError(400, 'Categoria pai inválida.', 'Bad Request');
  const id = crypto.randomUUID(),
    now = nowIso();
  try {
    await c.env.DB.prepare(
      'INSERT INTO categories(id,user_id,name,type,parent_category_id,color,icon,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    )
      .bind(
        id,
        c.get('userId'),
        x.name,
        x.type,
        x.parentCategoryId ?? null,
        x.color ?? null,
        x.icon ?? null,
        now,
        now,
      )
      .run();
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      throw new ApiError(409, 'Categoria já cadastrada.', 'Conflict');
    throw e;
  }
  return c.json(
    toBoolean(
      (await c.env.DB.prepare(`${CATEGORY} WHERE id=?`).bind(id).first<Record<string, unknown>>())!,
      ['isDefault', 'isActive'],
    ),
    201,
  );
});
categoryRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, categoryUpdateSchema),
    id = c.req.param('id');
  const r = await c.env.DB.prepare(`${CATEGORY} WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(id, c.get('userId'))
    .first<Record<string, unknown>>();
  if (!r) throw new ApiError(404, 'Categoria não encontrada.', 'Not Found');
  await c.env.DB.prepare(
    'UPDATE categories SET name=?,color=?,icon=?,is_active=?,updated_at=? WHERE id=? AND user_id=?',
  )
    .bind(
      x.name ?? r.name,
      x.color ?? r.color,
      x.icon ?? r.icon,
      x.isActive === undefined ? r.isActive : Number(x.isActive),
      nowIso(),
      id,
      c.get('userId'),
    )
    .run();
  return c.json(
    toBoolean(
      (await c.env.DB.prepare(`${CATEGORY} WHERE id=?`).bind(id).first<Record<string, unknown>>())!,
      ['isDefault', 'isActive'],
    ),
  );
});
categoryRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id'),
    r = await c.env.DB.prepare(
      'SELECT is_default FROM categories WHERE id=? AND user_id=? AND deleted_at IS NULL',
    )
      .bind(id, c.get('userId'))
      .first<{ is_default: number }>();
  if (!r) throw new ApiError(404, 'Categoria não encontrada.', 'Not Found');
  if (r.is_default)
    throw new ApiError(400, 'Categorias padrão não podem ser excluídas.', 'Bad Request');
  const now = nowIso();
  await c.env.DB.prepare('UPDATE categories SET is_active=0,deleted_at=?,updated_at=? WHERE id=?')
    .bind(now, now, id)
    .run();
  return c.json({ message: 'Categoria excluída.' });
});

export const transactionRoutes = new Hono<AppEnv>();
transactionRoutes.get('/', async (c) => {
  const q = c.req.query(),
    page = Math.max(1, Number(q.page) || 1),
    size = Math.min(100, Math.max(1, Number(q.pageSize) || 20));
  const where = [
      't.user_id=?',
      q.deleted && q.deleted !== '0' ? 't.deleted_at IS NOT NULL' : 't.deleted_at IS NULL',
    ],
    v: unknown[] = [c.get('userId')];
  for (const [sql, val] of [
    ['t.account_id=?', q.accountId],
    ['t.category_id=?', q.categoryId],
    ['t.transaction_type=?', q.type],
    ['t.status=?', q.status],
  ] as [string, string | undefined][])
    if (val) {
      where.push(sql);
      v.push(val);
    }
  if (q.from) {
    where.push('t.transaction_date>=?');
    v.push(dateOnly(q.from));
  }
  if (q.to) {
    where.push('t.transaction_date<=?');
    v.push(dateOnly(q.to));
  }
  if (q.search) {
    where.push('t.description LIKE ? COLLATE NOCASE');
    v.push(`%${q.search.slice(0, 100)}%`);
  }
  const clause = where.join(' AND '),
    [data, count] = await Promise.all([
      c.env.DB.prepare(
        `${TX} WHERE ${clause} ORDER BY t.transaction_date DESC,t.created_at DESC LIMIT ? OFFSET ?`,
      )
        .bind(...v, size, (page - 1) * size)
        .all<Joined>(),
      c.env.DB.prepare(`SELECT COUNT(*) total FROM transactions t WHERE ${clause}`)
        .bind(...v)
        .first<{ total: number }>(),
    ]);
  const total = count?.total ?? 0;
  return c.json({
    data: data.results.map(txJson),
    meta: { page, pageSize: size, total, totalPages: Math.ceil(total / size) },
  });
});
transactionRoutes.post('/', async (c) => {
  const x = await bodyAs(c, transactionSchema),
    userId = c.get('userId');
  await relations(c.env.DB, userId, x.accountId, x.categoryId, x.transactionType);
  const key = c.req.header('Idempotency-Key')?.slice(0, 100),
    hash = await sha256(JSON.stringify(x));
  if (key) {
    const old = await c.env.DB.prepare(
      'SELECT resource_id,request_hash FROM idempotency_keys WHERE user_id=? AND key=?',
    )
      .bind(userId, key)
      .first<{ resource_id: string; request_hash: string }>();
    if (old) {
      if (old.request_hash !== hash)
        throw new ApiError(
          409,
          'A chave de idempotência já foi usada com outro conteúdo.',
          'Conflict',
        );
      return c.json(await getTx(c.env.DB, userId, old.resource_id));
    }
  }
  const total = x.installmentTotal ?? 1,
    group = total > 1 ? crypto.randomUUID() : null,
    now = nowIso();
  const records = Array.from({ length: total }, (_, i) => ({
    id: crypto.randomUUID(),
    userId,
    accountId: x.accountId,
    categoryId: x.categoryId ?? null,
    description: total > 1 ? `${x.description} (${i + 1}/${total})` : x.description,
    amountCents: x.amountCents,
    transactionType: x.transactionType,
    transactionDate: addMonths(x.transactionDate, i),
    dueDate: x.dueDate ? addMonths(x.dueDate, i) : null,
    paymentDate: i === 0 ? (x.paymentDate ?? null) : null,
    status: i === 0 ? x.status : 'PENDING',
    paymentMethod: x.paymentMethod ?? null,
    notes: x.notes ?? null,
    installmentGroupId: group,
    installmentNumber: total > 1 ? i + 1 : null,
    installmentTotal: total > 1 ? total : null,
    now,
  }));
  const insert = c.env.DB.prepare(
    `INSERT INTO transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,transaction_date,due_date,payment_date,status,payment_method,notes,installment_group_id,installment_number,installment_total,created_at,updated_at)
   SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.accountId'),json_extract(value,'$.categoryId'),json_extract(value,'$.description'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionType'),json_extract(value,'$.transactionDate'),json_extract(value,'$.dueDate'),json_extract(value,'$.paymentDate'),json_extract(value,'$.status'),json_extract(value,'$.paymentMethod'),json_extract(value,'$.notes'),json_extract(value,'$.installmentGroupId'),json_extract(value,'$.installmentNumber'),json_extract(value,'$.installmentTotal'),json_extract(value,'$.now'),json_extract(value,'$.now') FROM json_each(?)`,
  ).bind(JSON.stringify(records));
  const statements = [insert];
  if (key)
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO idempotency_keys(id,user_id,key,resource_type,resource_id,request_hash,created_at) VALUES(?,?,?,'transaction',?,?,?)",
      ).bind(crypto.randomUUID(), userId, key, records[0]!.id, hash, now),
    );
  await c.env.DB.batch(statements);
  if (total === 1) return c.json(await getTx(c.env.DB, userId, records[0]!.id), 201);
  const result = await c.env.DB.prepare(
    `${TX} WHERE t.installment_group_id=? AND t.user_id=? ORDER BY t.installment_number`,
  )
    .bind(group, userId)
    .all<Joined>();
  return c.json({ data: result.results.map(txJson), installmentGroupId: group }, 201);
});
transactionRoutes.get('/:id', async (c) =>
  c.json(await getTx(c.env.DB, c.get('userId'), c.req.param('id'))),
);
transactionRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, transactionUpdateSchema),
    id = c.req.param('id'),
    userId = c.get('userId'),
    old = (await getTx(c.env.DB, userId, id)) as Record<string, unknown>;
  const accountId = (x.accountId ?? old.accountId) as string,
    categoryId = x.categoryId === undefined ? (old.categoryId as string | null) : x.categoryId,
    type = (x.transactionType ?? old.transactionType) as string;
  await relations(c.env.DB, userId, accountId, categoryId, type);
  const r = await c.env.DB.prepare(
    `UPDATE transactions SET account_id=?,category_id=?,description=?,amount_cents=?,transaction_type=?,transaction_date=?,due_date=?,payment_date=?,status=?,payment_method=?,notes=?,version=version+1,updated_at=? WHERE id=? AND user_id=? AND version=? AND deleted_at IS NULL`,
  )
    .bind(
      accountId,
      categoryId ?? null,
      x.description ?? old.description,
      x.amountCents ?? old.amountCents,
      type,
      x.transactionDate ?? old.transactionDate,
      x.dueDate === undefined ? old.dueDate : x.dueDate,
      x.paymentDate === undefined ? old.paymentDate : x.paymentDate,
      x.status ?? old.status,
      x.paymentMethod === undefined ? old.paymentMethod : x.paymentMethod,
      x.notes === undefined ? old.notes : x.notes,
      nowIso(),
      id,
      userId,
      x.version,
    )
    .run();
  if (!r.meta.changes)
    throw new ApiError(
      409,
      'O lançamento foi alterado em outro dispositivo. Atualize a tela.',
      'Conflict',
    );
  return c.json(await getTx(c.env.DB, userId, id));
});
transactionRoutes.delete('/:id', async (c) => {
  const now = nowIso(),
    r = await c.env.DB.prepare(
      'UPDATE transactions SET deleted_at=?,updated_at=?,version=version+1 WHERE id=? AND user_id=? AND deleted_at IS NULL',
    )
      .bind(now, now, c.req.param('id'), c.get('userId'))
      .run();
  assertChanges(r, 'Lançamento não encontrado.');
  return c.json({ message: 'Lançamento movido para a lixeira.' });
});
transactionRoutes.post('/:id/restore', async (c) => {
  const id = c.req.param('id'),
    old = (await getTx(c.env.DB, c.get('userId'), id, true)) as Record<string, unknown>;
  if (!old.deletedAt) throw new ApiError(400, 'O lançamento não está na lixeira.', 'Bad Request');
  await c.env.DB.prepare(
    'UPDATE transactions SET deleted_at=NULL,updated_at=?,version=version+1 WHERE id=? AND user_id=? AND deleted_at IS NOT NULL',
  )
    .bind(nowIso(), id, c.get('userId'))
    .run();
  return c.json(await getTx(c.env.DB, c.get('userId'), id));
});

export const transferRoutes = new Hono<AppEnv>();
transferRoutes.get('/', async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT t.id,t.source_account_id sourceAccountId,t.destination_account_id destinationAccountId,t.amount_cents amountCents,t.transaction_date transactionDate,t.description,t.status,t.version,t.created_at createdAt,t.updated_at updatedAt,sa.name sourceAccountName,da.name destinationAccountName FROM transfers t JOIN accounts sa ON sa.id=t.source_account_id JOIN accounts da ON da.id=t.destination_account_id WHERE t.user_id=? AND t.deleted_at IS NULL ORDER BY t.transaction_date DESC`,
  )
    .bind(c.get('userId'))
    .all();
  return c.json(r.results);
});
transferRoutes.post('/', async (c) => {
  const x = await bodyAs(c, transferSchema),
    userId = c.get('userId');
  if (x.sourceAccountId === x.destinationAccountId)
    throw new ApiError(400, 'As contas de origem e destino devem ser diferentes.', 'Bad Request');
  const valid = await c.env.DB.prepare(
    'SELECT COUNT(*) total FROM accounts WHERE id IN (?,?) AND user_id=? AND deleted_at IS NULL AND is_active=1',
  )
    .bind(x.sourceAccountId, x.destinationAccountId, userId)
    .first<{ total: number }>();
  if (valid?.total !== 2)
    throw new ApiError(400, 'Conta de origem ou destino inválida.', 'Bad Request');
  const key = c.req.header('Idempotency-Key')?.slice(0, 100),
    hash = await sha256(JSON.stringify(x));
  if (key) {
    const old = await c.env.DB.prepare(
      'SELECT resource_id,request_hash FROM idempotency_keys WHERE user_id=? AND key=?',
    )
      .bind(userId, key)
      .first<{ resource_id: string; request_hash: string }>();
    if (old) {
      if (old.request_hash !== hash)
        throw new ApiError(409, 'Chave de idempotência reutilizada.', 'Conflict');
      return c.json(
        await c.env.DB.prepare('SELECT * FROM transfers WHERE id=? AND user_id=?')
          .bind(old.resource_id, userId)
          .first(),
      );
    }
  }
  const id = crypto.randomUUID(),
    now = nowIso(),
    stmts = [
      c.env.DB.prepare(
        'INSERT INTO transfers(id,user_id,source_account_id,destination_account_id,amount_cents,transaction_date,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      ).bind(
        id,
        userId,
        x.sourceAccountId,
        x.destinationAccountId,
        x.amountCents,
        x.transactionDate,
        x.description ?? null,
        x.status,
        now,
        now,
      ),
    ];
  if (key)
    stmts.push(
      c.env.DB.prepare(
        "INSERT INTO idempotency_keys(id,user_id,key,resource_type,resource_id,request_hash,created_at) VALUES(?,?,?,'transfer',?,?,?)",
      ).bind(crypto.randomUUID(), userId, key, id, hash, now),
    );
  await c.env.DB.batch(stmts);
  return c.json(await c.env.DB.prepare('SELECT * FROM transfers WHERE id=?').bind(id).first(), 201);
});
transferRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, transferUpdateSchema),
    id = c.req.param('id'),
    old = await c.env.DB.prepare(
      'SELECT transaction_date,description FROM transfers WHERE id=? AND user_id=? AND deleted_at IS NULL',
    )
      .bind(id, c.get('userId'))
      .first<{ transaction_date: string; description: string | null }>();
  if (!old) throw new ApiError(404, 'Transferência não encontrada.', 'Not Found');
  const r = await c.env.DB.prepare(
    'UPDATE transfers SET transaction_date=?,description=?,version=version+1,updated_at=? WHERE id=? AND user_id=? AND version=? AND deleted_at IS NULL',
  )
    .bind(
      x.transactionDate ?? old.transaction_date,
      x.description ?? old.description,
      nowIso(),
      id,
      c.get('userId'),
      x.version,
    )
    .run();
  if (!r.meta.changes)
    throw new ApiError(409, 'A transferência foi alterada em outro dispositivo.', 'Conflict');
  return c.json(await c.env.DB.prepare('SELECT * FROM transfers WHERE id=?').bind(id).first());
});
transferRoutes.delete('/:id', async (c) => {
  const now = nowIso(),
    r = await c.env.DB.prepare(
      "UPDATE transfers SET deleted_at=?,status='CANCELED',updated_at=?,version=version+1 WHERE id=? AND user_id=? AND deleted_at IS NULL",
    )
      .bind(now, now, c.req.param('id'), c.get('userId'))
      .run();
  assertChanges(r, 'Transferência não encontrada.');
  return c.json({ message: 'Transferência removida.' });
});

export const budgetRoutes = new Hono<AppEnv>();
budgetRoutes.get('/', async (c) => {
  const m = Number(c.req.query('month')) || null,
    y = Number(c.req.query('year')) || null,
    r = await c.env.DB.prepare(
      `SELECT b.id,b.category_id categoryId,b.reference_month referenceMonth,b.reference_year referenceYear,b.limit_amount_cents limitAmountCents,b.alert_percentage alertPercentage,b.created_at createdAt,b.updated_at updatedAt,cat.name categoryName,cat.type categoryType,cat.color categoryColor,cat.icon categoryIcon,COALESCE(SUM(CASE WHEN t.status='PAID' AND t.transaction_type='EXPENSE' AND t.deleted_at IS NULL AND substr(t.transaction_date,1,7)=printf('%04d-%02d',b.reference_year,b.reference_month) THEN t.amount_cents ELSE 0 END),0) spentCents FROM budgets b JOIN categories cat ON cat.id=b.category_id LEFT JOIN transactions t ON t.category_id=b.category_id AND t.user_id=b.user_id WHERE b.user_id=? AND (? IS NULL OR b.reference_month=?) AND (? IS NULL OR b.reference_year=?) GROUP BY b.id ORDER BY cat.name`,
    )
      .bind(c.get('userId'), m, m, y, y)
      .all<Record<string, unknown>>();
  return c.json(
    r.results.map((x) => ({
      ...x,
      percentage: Number(x.limitAmountCents)
        ? (Number(x.spentCents) * 100) / Number(x.limitAmountCents)
        : 0,
      category: {
        id: x.categoryId,
        name: x.categoryName,
        type: x.categoryType,
        color: x.categoryColor,
        icon: x.categoryIcon,
      },
    })),
  );
});
budgetRoutes.post('/', async (c) => {
  const x = await bodyAs(c, budgetSchema),
    cat = await c.env.DB.prepare(
      "SELECT id,name,type,color,icon FROM categories WHERE id=? AND user_id=? AND type='EXPENSE' AND deleted_at IS NULL",
    )
      .bind(x.categoryId, c.get('userId'))
      .first<Record<string, unknown>>();
  if (!cat) throw new ApiError(400, 'Categoria de despesa inválida.', 'Bad Request');
  const id = crypto.randomUUID(),
    now = nowIso();
  try {
    await c.env.DB.prepare(
      'INSERT INTO budgets(id,user_id,category_id,reference_month,reference_year,limit_amount_cents,alert_percentage,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    )
      .bind(
        id,
        c.get('userId'),
        x.categoryId,
        x.referenceMonth,
        x.referenceYear,
        x.limitAmountCents,
        x.alertPercentage,
        now,
        now,
      )
      .run();
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      throw new ApiError(409, 'Já existe orçamento para esta categoria no período.', 'Conflict');
    throw e;
  }
  return c.json(
    { id, ...x, category: cat, spentCents: 0, percentage: 0, createdAt: now, updatedAt: now },
    201,
  );
});
budgetRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, budgetUpdateSchema),
    id = c.req.param('id'),
    old = await c.env.DB.prepare(
      'SELECT limit_amount_cents,alert_percentage FROM budgets WHERE id=? AND user_id=?',
    )
      .bind(id, c.get('userId'))
      .first<{ limit_amount_cents: number; alert_percentage: number }>();
  if (!old) throw new ApiError(404, 'Orçamento não encontrado.', 'Not Found');
  await c.env.DB.prepare(
    'UPDATE budgets SET limit_amount_cents=?,alert_percentage=?,updated_at=? WHERE id=?',
  )
    .bind(
      x.limitAmountCents ?? old.limit_amount_cents,
      x.alertPercentage ?? old.alert_percentage,
      nowIso(),
      id,
    )
    .run();
  return c.json(await c.env.DB.prepare('SELECT * FROM budgets WHERE id=?').bind(id).first());
});
budgetRoutes.delete('/:id', async (c) => {
  const r = await c.env.DB.prepare('DELETE FROM budgets WHERE id=? AND user_id=?')
    .bind(c.req.param('id'), c.get('userId'))
    .run();
  assertChanges(r, 'Orçamento não encontrado.');
  return c.json({ message: 'Orçamento excluído.' });
});

export const recurringRoutes = new Hono<AppEnv>();
recurringRoutes.get('/', async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT r.id,r.account_id accountId,r.category_id categoryId,r.description,r.amount_cents amountCents,r.transaction_type transactionType,r.frequency,r.interval,r.start_date startDate,r.end_date endDate,r.next_generation_date nextGenerationDate,r.is_active isActive,a.id account__id,a.name account__name,a.type account__type,a.current_balance_cents account__currentBalanceCents,a.currency account__currency,a.color account__color,a.icon account__icon,a.is_active account__isActive,cat.id category__id,cat.name category__name,cat.type category__type,cat.color category__color,cat.icon category__icon FROM recurring_transactions r JOIN accounts a ON a.id=r.account_id LEFT JOIN categories cat ON cat.id=r.category_id WHERE r.user_id=? ORDER BY r.is_active DESC,r.next_generation_date`,
  )
    .bind(c.get('userId'))
    .all<Record<string, unknown>>();
  return c.json(
    r.results.map((x) => ({
      id: x.id,
      accountId: x.accountId,
      categoryId: x.categoryId,
      description: x.description,
      amountCents: x.amountCents,
      transactionType: x.transactionType,
      frequency: x.frequency,
      interval: x.interval,
      startDate: x.startDate,
      endDate: x.endDate,
      nextGenerationDate: x.nextGenerationDate,
      isActive: Boolean(x.isActive),
      account: {
        id: x.account__id,
        name: x.account__name,
        type: x.account__type,
        currentBalanceCents: x.account__currentBalanceCents,
        currency: x.account__currency,
        color: x.account__color,
        icon: x.account__icon,
        isActive: Boolean(x.account__isActive),
      },
      category: x.category__id
        ? {
            id: x.category__id,
            name: x.category__name,
            type: x.category__type,
            color: x.category__color,
            icon: x.category__icon,
          }
        : null,
    })),
  );
});
recurringRoutes.post('/', async (c) => {
  const x = await bodyAs(c, recurringSchema),
    id = crypto.randomUUID(),
    now = nowIso();
  await relations(c.env.DB, c.get('userId'), x.accountId, x.categoryId, x.transactionType);
  await c.env.DB.prepare(
    'INSERT INTO recurring_transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,frequency,interval,start_date,end_date,next_generation_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  )
    .bind(
      id,
      c.get('userId'),
      x.accountId,
      x.categoryId ?? null,
      x.description,
      x.amountCents,
      x.transactionType,
      x.frequency,
      x.interval,
      x.startDate,
      x.endDate ?? null,
      x.startDate,
      now,
      now,
    )
    .run();
  return c.json(
    { id, ...x, categoryId: x.categoryId ?? null, nextGenerationDate: x.startDate, isActive: true },
    201,
  );
});
recurringRoutes.patch('/:id', async (c) => {
  const x = await bodyAs(c, recurringUpdateSchema),
    id = c.req.param('id'),
    old = await c.env.DB.prepare(
      'SELECT description,amount_cents,is_active,end_date FROM recurring_transactions WHERE id=? AND user_id=?',
    )
      .bind(id, c.get('userId'))
      .first<{
        description: string;
        amount_cents: number;
        is_active: number;
        end_date: string | null;
      }>();
  if (!old) throw new ApiError(404, 'Recorrência não encontrada.', 'Not Found');
  await c.env.DB.prepare(
    'UPDATE recurring_transactions SET description=?,amount_cents=?,is_active=?,end_date=?,updated_at=? WHERE id=? AND user_id=?',
  )
    .bind(
      x.description ?? old.description,
      x.amountCents ?? old.amount_cents,
      x.isActive === undefined ? old.is_active : Number(x.isActive),
      x.endDate === undefined ? old.end_date : x.endDate,
      nowIso(),
      id,
      c.get('userId'),
    )
    .run();
  return c.json({ id, ...old, ...x });
});
recurringRoutes.delete('/:id', async (c) => {
  const r = await c.env.DB.prepare('DELETE FROM recurring_transactions WHERE id=? AND user_id=?')
    .bind(c.req.param('id'), c.get('userId'))
    .run();
  assertChanges(r, 'Recorrência não encontrada.');
  return c.json({ message: 'Recorrência excluída.' });
});
recurringRoutes.post('/generate-due', async (c) => {
  const until = new Date().toISOString().slice(0, 10),
    due = await c.env.DB.prepare(
      'SELECT * FROM recurring_transactions WHERE user_id=? AND is_active=1 AND next_generation_date<=?',
    )
      .bind(c.get('userId'), until)
      .all<Record<string, unknown>>(),
    records: Record<string, unknown>[] = [],
    updates: { id: string; next: string; active: number }[] = [],
    now = nowIso();
  for (const item of due.results) {
    let next = String(item.next_generation_date),
      guard = 0;
    const end = item.end_date ? String(item.end_date) : null;
    while (next <= until && (!end || next <= end) && guard < 1000) {
      records.push({
        id: crypto.randomUUID(),
        userId: c.get('userId'),
        accountId: item.account_id,
        categoryId: item.category_id,
        description: item.description,
        amountCents: item.amount_cents,
        transactionType: item.transaction_type,
        date: next,
        recurringId: item.id,
        now,
      });
      next = addDate(next, String(item.frequency), Number(item.interval));
      guard += 1;
    }
    updates.push({ id: String(item.id), next, active: end && next > end ? 0 : 1 });
  }
  if (!records.length) return c.json({ generated: 0 });
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO transactions(id,user_id,account_id,category_id,description,amount_cents,transaction_type,transaction_date,due_date,status,recurring_transaction_id,created_at,updated_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.userId'),json_extract(value,'$.accountId'),json_extract(value,'$.categoryId'),json_extract(value,'$.description'),json_extract(value,'$.amountCents'),json_extract(value,'$.transactionType'),json_extract(value,'$.date'),json_extract(value,'$.date'),'PENDING',json_extract(value,'$.recurringId'),json_extract(value,'$.now'),json_extract(value,'$.now') FROM json_each(?)`,
    ).bind(JSON.stringify(records)),
    c.env.DB.prepare(
      `UPDATE recurring_transactions SET next_generation_date=(SELECT json_extract(value,'$.next') FROM json_each(?) WHERE json_extract(value,'$.id')=recurring_transactions.id),is_active=(SELECT json_extract(value,'$.active') FROM json_each(?) WHERE json_extract(value,'$.id')=recurring_transactions.id),updated_at=? WHERE id IN(SELECT json_extract(value,'$.id') FROM json_each(?))`,
    ).bind(JSON.stringify(updates), JSON.stringify(updates), now, JSON.stringify(updates)),
  ]);
  return c.json({ generated: records.length });
});
