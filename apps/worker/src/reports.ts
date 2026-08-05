import { Hono, type Context } from 'hono';
import { monthRange } from './lib';
import type { AppEnv } from './types';
function period(c: Context<AppEnv>) {
  const n = new Date(),
    month = Math.min(12, Math.max(1, Number(c.req.query('month')) || n.getUTCMonth() + 1)),
    year = Math.min(2200, Math.max(2000, Number(c.req.query('year')) || n.getUTCFullYear()));
  return { month, year, ...monthRange(month, year) };
}
export const reportRoutes = new Hono<AppEnv>();
reportRoutes.get('/summary', async (c) => {
  const { start, end } = period(c),
    u = c.get('userId');
  const [balance, groups, recent] = await Promise.all([
    c.env.DB.prepare(
      'SELECT COALESCE(SUM(current_balance_cents),0) balance FROM accounts WHERE user_id=? AND deleted_at IS NULL AND is_active=1',
    )
      .bind(u)
      .first<{ balance: number }>(),
    c.env.DB.prepare(
      `SELECT transaction_type type,status,COALESCE(SUM(amount_cents),0) amount FROM transactions WHERE user_id=? AND deleted_at IS NULL AND ((status='PAID' AND transaction_date BETWEEN ? AND ?) OR (status='PENDING' AND due_date BETWEEN ? AND ?)) GROUP BY transaction_type,status`,
    )
      .bind(u, start, end, start, end)
      .all<{ type: string; status: string; amount: number }>(),
    c.env.DB.prepare(
      `SELECT t.id,t.account_id accountId,t.category_id categoryId,t.description,t.amount_cents amountCents,t.transaction_type transactionType,t.transaction_date transactionDate,t.due_date dueDate,t.payment_date paymentDate,t.status,t.payment_method paymentMethod,t.notes,t.installment_number installmentNumber,t.installment_total installmentTotal,a.id accountJoinedId,a.name accountName,a.color accountColor,cat.id categoryJoinedId,cat.name categoryName,cat.color categoryColor FROM transactions t JOIN accounts a ON a.id=t.account_id LEFT JOIN categories cat ON cat.id=t.category_id WHERE t.user_id=? AND t.deleted_at IS NULL ORDER BY t.transaction_date DESC,t.created_at DESC LIMIT 6`,
    )
      .bind(u)
      .all<Record<string, unknown>>(),
  ]);
  const amount = (type: string, status: string) =>
      groups.results.find((x) => x.type === type && x.status === status)?.amount ?? 0,
    income = amount('INCOME', 'PAID'),
    expense = amount('EXPENSE', 'PAID');
  return c.json({
    balanceCents: balance?.balance ?? 0,
    incomeCents: income,
    expenseCents: expense,
    pendingIncomeCents: amount('INCOME', 'PENDING'),
    pendingExpenseCents: amount('EXPENSE', 'PENDING'),
    savingsRate: income > 0 ? ((income - expense) * 100) / income : 0,
    recentTransactions: recent.results.map((x) => ({
      id: x.id,
      accountId: x.accountId,
      categoryId: x.categoryId,
      description: x.description,
      amountCents: x.amountCents,
      transactionType: x.transactionType,
      transactionDate: x.transactionDate,
      dueDate: x.dueDate,
      paymentDate: x.paymentDate,
      status: x.status,
      paymentMethod: x.paymentMethod,
      notes: x.notes,
      installmentNumber: x.installmentNumber,
      installmentTotal: x.installmentTotal,
      account: { id: x.accountJoinedId, name: x.accountName, color: x.accountColor },
      category: x.categoryJoinedId
        ? { id: x.categoryJoinedId, name: x.categoryName, color: x.categoryColor }
        : null,
    })),
  });
});
reportRoutes.get('/categories', async (c) => {
  const { start, end } = period(c),
    r = await c.env.DB.prepare(
      `SELECT t.category_id categoryId,COALESCE(cat.name,'Sem categoria') name,COALESCE(cat.color,'#8b8c96') color,SUM(t.amount_cents) amountCents FROM transactions t LEFT JOIN categories cat ON cat.id=t.category_id WHERE t.user_id=? AND t.deleted_at IS NULL AND t.status='PAID' AND t.transaction_type='EXPENSE' AND t.transaction_date BETWEEN ? AND ? GROUP BY t.category_id,cat.name,cat.color ORDER BY amountCents DESC`,
    )
      .bind(c.get('userId'), start, end)
      .all();
  return c.json(r.results);
});
reportRoutes.get('/evolution', async (c) => {
  const count = Math.min(60, Math.max(1, Number(c.req.query('months')) || 6)),
    now = new Date(),
    periods = Array.from({ length: count }, (_, i) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1));
      return {
        month: d.toISOString().slice(0, 7),
        ...monthRange(d.getUTCMonth() + 1, d.getUTCFullYear()),
      };
    }),
    r = await c.env.DB.prepare(
      `SELECT substr(transaction_date,1,7) month,transaction_type type,SUM(amount_cents) amount FROM transactions WHERE user_id=? AND deleted_at IS NULL AND status='PAID' AND transaction_date BETWEEN ? AND ? GROUP BY month,transaction_type`,
    )
      .bind(c.get('userId'), periods[0]!.start, periods.at(-1)!.end)
      .all<{ month: string; type: string; amount: number }>();
  return c.json(
    periods.map((p) => {
      const income = r.results.find((x) => x.month === p.month && x.type === 'INCOME')?.amount ?? 0,
        expense = r.results.find((x) => x.month === p.month && x.type === 'EXPENSE')?.amount ?? 0;
      return {
        month: p.month,
        incomeCents: income,
        expenseCents: expense,
        resultCents: income - expense,
      };
    }),
  );
});
reportRoutes.get('/cash-flow', async (c) => {
  const { start, end } = period(c),
    r = await c.env.DB.prepare(
      `SELECT transaction_date date,amount_cents amountCents,transaction_type type,status FROM transactions WHERE user_id=? AND deleted_at IS NULL AND transaction_date BETWEEN ? AND ? ORDER BY transaction_date,created_at`,
    )
      .bind(c.get('userId'), start, end)
      .all<{ date: string; amountCents: number; type: string; status: string }>();
  let realized = 0,
    projected = 0;
  return c.json(
    r.results.map((x) => {
      const signed = x.type === 'INCOME' ? x.amountCents : -x.amountCents;
      if (x.status === 'PAID') realized += signed;
      if (x.status !== 'CANCELED') projected += signed;
      return { date: x.date, realizedCents: realized, projectedCents: projected };
    }),
  );
});
reportRoutes.get('/budget-comparison', async (c) => {
  const { month, year } = period(c),
    r = await c.env.DB.prepare(
      `SELECT b.id,b.category_id categoryId,b.reference_month referenceMonth,b.reference_year referenceYear,b.limit_amount_cents limitAmountCents,b.alert_percentage alertPercentage,cat.name categoryName,cat.color categoryColor FROM budgets b JOIN categories cat ON cat.id=b.category_id WHERE b.user_id=? AND b.reference_month=? AND b.reference_year=? ORDER BY cat.name`,
    )
      .bind(c.get('userId'), month, year)
      .all<Record<string, unknown>>();
  return c.json(
    r.results.map((x) => ({
      id: x.id,
      categoryId: x.categoryId,
      referenceMonth: x.referenceMonth,
      referenceYear: x.referenceYear,
      limitAmountCents: x.limitAmountCents,
      alertPercentage: x.alertPercentage,
      category: { id: x.categoryId, name: x.categoryName, color: x.categoryColor },
    })),
  );
});
