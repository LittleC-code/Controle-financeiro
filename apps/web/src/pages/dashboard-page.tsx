import type { DashboardSummary } from '@orbe/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CircleAlert,
  Plus,
  ReceiptText,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, ErrorNotice, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatMoney, monthLabel } from '../lib/format';

interface EvolutionItem {
  month: string;
  incomeCents: number;
  expenseCents: number;
  resultCents: number;
}

interface CategoryItem {
  categoryId: string | null;
  name: string;
  color: string;
  amountCents: number;
}

export function DashboardPage() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const { hiddenValues } = usePreferences();
  const summary = useQuery({
    queryKey: ['summary', month, year],
    queryFn: () => api.get<DashboardSummary>(`/reports/summary?month=${month}&year=${year}`),
  });
  const evolution = useQuery({
    queryKey: ['evolution'],
    queryFn: () => api.get<EvolutionItem[]>('/reports/evolution?months=6'),
  });
  const categories = useQuery({
    queryKey: ['categories-report', month, year],
    queryFn: () => api.get<CategoryItem[]>(`/reports/categories?month=${month}&year=${year}`),
  });

  if (summary.isError)
    return (
      <ErrorNotice
        message="Não foi possível carregar seu resumo financeiro."
        onRetry={() => summary.refetch()}
      />
    );

  const data = summary.data;
  const resultCents = (data?.incomeCents ?? 0) - (data?.expenseCents ?? 0);
  const chartData =
    evolution.data?.map((item) => ({
      ...item,
      label: new Intl.DateTimeFormat('pt-BR', { month: 'short' })
        .format(new Date(`${item.month}-02`))
        .replace('.', ''),
      income: item.incomeCents / 100,
      expense: item.expenseCents / 100,
    })) ?? [];
  const categoryTotal = categories.data?.reduce((total, item) => total + item.amountCents, 0) ?? 0;

  return (
    <div className="dashboard">
      <header className="dashboard__welcome">
        <div>
          <span className="eyebrow">{monthLabel()}</span>
          <h1>Seu dinheiro, em perspectiva.</h1>
          <p>Acompanhe o que entrou, o que saiu e onde você pode ajustar.</p>
        </div>
        <Link to="/transacoes/nova" className="button button--primary">
          <Plus size={18} /> Novo lançamento
        </Link>
      </header>

      <section className="summary-grid" aria-label="Resumo financeiro">
        <Card className="balance-card">
          <div className="metric-title">
            <span className="metric-icon metric-icon--purple">
              <Wallet size={19} />
            </span>
            <span>Saldo total</span>
            <small>em todas as contas</small>
          </div>
          {summary.isLoading ? (
            <Skeleton className="metric-skeleton" />
          ) : (
            <strong>{formatMoney(data?.balanceCents ?? 0, hiddenValues)}</strong>
          )}
          <span className="metric-note metric-note--positive">
            <TrendingUp size={15} /> Patrimônio disponível agora
          </span>
          <div className="balance-card__glow" />
        </Card>
        <Card>
          <div className="metric-title">
            <span className="metric-icon metric-icon--green">
              <ArrowUpRight size={19} />
            </span>
            <span>Receitas</span>
            <small>recebidas no mês</small>
          </div>
          {summary.isLoading ? (
            <Skeleton className="metric-skeleton" />
          ) : (
            <strong>{formatMoney(data?.incomeCents ?? 0, hiddenValues)}</strong>
          )}
          <span className="metric-note">
            {formatMoney(data?.pendingIncomeCents ?? 0, hiddenValues)} a receber
          </span>
        </Card>
        <Card>
          <div className="metric-title">
            <span className="metric-icon metric-icon--coral">
              <ArrowDownRight size={19} />
            </span>
            <span>Despesas</span>
            <small>pagas no mês</small>
          </div>
          {summary.isLoading ? (
            <Skeleton className="metric-skeleton" />
          ) : (
            <strong>{formatMoney(data?.expenseCents ?? 0, hiddenValues)}</strong>
          )}
          <span className="metric-note">
            {formatMoney(data?.pendingExpenseCents ?? 0, hiddenValues)} a pagar
          </span>
        </Card>
        <Card className="result-card">
          <div className="metric-title">
            <span className="metric-icon metric-icon--lime">
              <Sparkles size={19} />
            </span>
            <span>Resultado</span>
            <small>receitas − despesas</small>
          </div>
          {summary.isLoading ? (
            <Skeleton className="metric-skeleton" />
          ) : (
            <strong className={resultCents < 0 ? 'negative' : ''}>
              {formatMoney(resultCents, hiddenValues)}
            </strong>
          )}
          <span className="metric-note">
            {(data?.savingsRate ?? 0).toFixed(1)}% da renda preservada
          </span>
        </Card>
      </section>

      <section className="dashboard-grid">
        <Card className="evolution-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Ritmo financeiro</span>
              <h2>Entradas e saídas</h2>
            </div>
            <Link to="/relatorios">
              Ver relatório <ArrowRight size={15} />
            </Link>
          </div>
          {evolution.isLoading ? (
            <Skeleton className="chart-skeleton" />
          ) : chartData.length ? (
            <div className="chart-wrap" aria-label="Gráfico de evolução dos últimos seis meses">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 4, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6657d9" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#6657d9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--line)" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 12 }}
                  />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value) * 100, hiddenValues)}
                    contentStyle={{
                      border: '1px solid var(--line)',
                      borderRadius: 12,
                      background: 'var(--surface)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Receitas"
                    stroke="#6657d9"
                    strokeWidth={2.5}
                    fill="url(#incomeGradient)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Despesas"
                    stroke="#ec795c"
                    strokeWidth={2}
                    fill="transparent"
                    strokeDasharray="4 3"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="chart-empty">
              Registre seus primeiros lançamentos para acompanhar a evolução.
            </div>
          )}
          <div className="chart-legend">
            <span>
              <i className="legend-dot legend-dot--purple" /> Receitas
            </span>
            <span>
              <i className="legend-dot legend-dot--coral" /> Despesas
            </span>
          </div>
        </Card>

        <Card className="categories-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Distribuição</span>
              <h2>Gastos por categoria</h2>
            </div>
            <Link to="/categorias">
              <ChevronRight size={18} />
            </Link>
          </div>
          {categories.isLoading ? (
            <Skeleton className="chart-skeleton" />
          ) : categories.data?.length ? (
            <div className="category-chart">
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categories.data}
                      dataKey="amountCents"
                      nameKey="name"
                      innerRadius="67%"
                      outerRadius="90%"
                      paddingAngle={3}
                      stroke="none"
                    >
                      {categories.data.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div>
                  <small>Total</small>
                  <strong>{formatMoney(categoryTotal, hiddenValues)}</strong>
                </div>
              </div>
              <div className="category-list">
                {categories.data.slice(0, 4).map((item) => (
                  <div key={item.name}>
                    <i style={{ background: item.color }} />
                    <span>{item.name}</span>
                    <strong>
                      {categoryTotal ? Math.round((item.amountCents / categoryTotal) * 100) : 0}%
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="chart-empty">Seus gastos categorizados aparecerão aqui.</div>
          )}
        </Card>

        <Card className="recent-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Movimentações</span>
              <h2>Transações recentes</h2>
            </div>
            <Link to="/transacoes">
              Ver todas <ArrowRight size={15} />
            </Link>
          </div>
          <div className="transaction-list">
            {summary.isLoading ? (
              Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="transaction-skeleton" />
              ))
            ) : data?.recentTransactions.length ? (
              data.recentTransactions.map((transaction) => (
                <Link
                  to={`/transacoes/${transaction.id}`}
                  key={transaction.id}
                  className="transaction-row"
                >
                  <span
                    className={`transaction-row__icon ${transaction.transactionType === 'INCOME' ? 'income' : ''}`}
                  >
                    <ReceiptText size={18} />
                  </span>
                  <div>
                    <strong>{transaction.description}</strong>
                    <span>
                      {transaction.category?.name ?? 'Sem categoria'} ·{' '}
                      {formatDate(transaction.transactionDate)}
                    </span>
                  </div>
                  <span className={`status-pill status-pill--${transaction.status.toLowerCase()}`}>
                    {transaction.status === 'PAID'
                      ? 'Realizado'
                      : transaction.status === 'PENDING'
                        ? 'Pendente'
                        : 'Cancelado'}
                  </span>
                  <strong
                    className={
                      transaction.transactionType === 'INCOME' ? 'money-positive' : 'money-negative'
                    }
                  >
                    {transaction.transactionType === 'INCOME' ? '+' : '−'}{' '}
                    {formatMoney(transaction.amountCents, hiddenValues)}
                  </strong>
                </Link>
              ))
            ) : (
              <div className="chart-empty">Ainda não há movimentações neste período.</div>
            )}
          </div>
        </Card>

        <Card className="attention-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Próximos passos</span>
              <h2>Para sua atenção</h2>
            </div>
            <CircleAlert size={20} />
          </div>
          <div className="attention-list">
            <Link to="/transacoes?status=PENDING">
              <span className="attention-icon">
                <CalendarClock size={19} />
              </span>
              <div>
                <strong>Contas pendentes</strong>
                <span>
                  {formatMoney(data?.pendingExpenseCents ?? 0, hiddenValues)} aguardando pagamento
                </span>
              </div>
              <ChevronRight size={17} />
            </Link>
            <Link to="/orcamentos">
              <span className="attention-icon attention-icon--green">
                <TrendingUp size={19} />
              </span>
              <div>
                <strong>Planeje seus limites</strong>
                <span>Crie alertas antes de ultrapassar o orçamento</span>
              </div>
              <ChevronRight size={17} />
            </Link>
          </div>
          <Button variant="secondary" onClick={() => undefined}>
            Revisar meu mês
          </Button>
        </Card>
      </section>
    </div>
  );
}
