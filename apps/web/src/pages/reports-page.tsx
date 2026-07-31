import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';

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

export function ReportsPage() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const { hiddenValues } = usePreferences();
  const evolution = useQuery({
    queryKey: ['evolution', 12],
    queryFn: () => api.get<EvolutionItem[]>('/reports/evolution?months=12'),
  });
  const categories = useQuery({
    queryKey: ['categories-report', month, year],
    queryFn: () => api.get<CategoryItem[]>(`/reports/categories?month=${month}&year=${year}`),
  });
  const chartData =
    evolution.data?.map((item) => ({
      ...item,
      label: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(
        new Date(`${item.month}-02`),
      ),
      receitas: item.incomeCents / 100,
      despesas: item.expenseCents / 100,
    })) ?? [];
  const totalIncome = evolution.data?.reduce((sum, item) => sum + item.incomeCents, 0) ?? 0;
  const totalExpense = evolution.data?.reduce((sum, item) => sum + item.expenseCents, 0) ?? 0;
  const categoryTotal = categories.data?.reduce((sum, item) => sum + item.amountCents, 0) ?? 0;

  return (
    <div>
      <PageHeader
        eyebrow="Análise"
        title="Relatórios"
        description="Compare períodos, identifique padrões e transforme seu histórico em decisões."
        action={
          <Button
            variant="secondary"
            onClick={() => window.open(api.downloadUrl('/exports/csv'), '_blank')}
          >
            <Download size={17} /> Exportar CSV
          </Button>
        }
      />
      {(evolution.isError || categories.isError) && (
        <ErrorNotice message="Alguns dados do relatório não puderam ser carregados." />
      )}
      <section className="report-kpis">
        <Card>
          <span className="metric-icon metric-icon--green">
            <TrendingUp size={19} />
          </span>
          <div>
            <small>Receitas em 12 meses</small>
            <strong>{formatMoney(totalIncome, hiddenValues)}</strong>
          </div>
        </Card>
        <Card>
          <span className="metric-icon metric-icon--coral">
            <TrendingDown size={19} />
          </span>
          <div>
            <small>Despesas em 12 meses</small>
            <strong>{formatMoney(totalExpense, hiddenValues)}</strong>
          </div>
        </Card>
        <Card>
          <span className="metric-icon metric-icon--purple">
            <BarChart3 size={19} />
          </span>
          <div>
            <small>Resultado acumulado</small>
            <strong>{formatMoney(totalIncome - totalExpense, hiddenValues)}</strong>
          </div>
        </Card>
      </section>
      <div className="reports-grid">
        <Card className="report-chart-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Últimos 12 meses</span>
              <h2>Evolução financeira</h2>
            </div>
          </div>
          {evolution.isLoading ? (
            <Skeleton className="report-chart-skeleton" />
          ) : (
            <div className="report-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={3}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    width={52}
                    tickFormatter={(value) => `${Math.round(value / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value) * 100, hiddenValues)}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--line)',
                      borderRadius: 12,
                    }}
                  />
                  <Legend />
                  <Bar dataKey="receitas" fill="#6657d9" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="despesas" fill="#ec795c" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="ranking-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Mês atual</span>
              <h2>Maiores gastos</h2>
            </div>
          </div>
          {categories.isLoading ? (
            <Skeleton className="report-chart-skeleton" />
          ) : categories.data?.length ? (
            <div className="ranking-list">
              {categories.data.map((item, index) => (
                <div key={item.name}>
                  <span className="ranking-number">{String(index + 1).padStart(2, '0')}</span>
                  <i style={{ background: item.color }} />
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {categoryTotal ? ((item.amountCents / categoryTotal) * 100).toFixed(1) : 0}%
                      do total
                    </span>
                  </div>
                  <b>{formatMoney(item.amountCents, hiddenValues)}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="chart-empty">Ainda não há despesas realizadas neste mês.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
