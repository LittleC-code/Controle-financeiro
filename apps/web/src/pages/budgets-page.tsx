import type { Category } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Gauge, Plus, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatMoney, moneyToCents, monthLabel } from '../lib/format';

interface Budget {
  id: string;
  categoryId: string;
  referenceMonth: number;
  referenceYear: number;
  limitAmountCents: number;
  spentCents: number;
  percentage: number;
  alertPercentage: number;
  category: Category;
}
interface BudgetForm {
  categoryId: string;
  limit: string;
  alertPercentage: number;
}

export function BudgetsPage() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const [creating, setCreating] = useState(false);
  const { hiddenValues } = usePreferences();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['budgets', month, year],
    queryFn: () => api.get<Budget[]>(`/budgets?month=${month}&year=${year}`),
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
  });
  const { register, handleSubmit, reset } = useForm<BudgetForm>({
    defaultValues: { alertPercentage: 80 },
  });
  const create = useMutation({
    mutationFn: (form: BudgetForm) =>
      api.post('/budgets', {
        categoryId: form.categoryId,
        limitAmountCents: moneyToCents(form.limit),
        alertPercentage: Number(form.alertPercentage),
        referenceMonth: month,
        referenceYear: year,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['budgets'] });
      reset();
      setCreating(false);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/budgets/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budgets'] }),
  });
  const totalLimit = query.data?.reduce((sum, budget) => sum + budget.limitAmountCents, 0) ?? 0;
  const totalSpent = query.data?.reduce((sum, budget) => sum + budget.spentCents, 0) ?? 0;
  const used = totalLimit ? Math.min((totalSpent / totalLimit) * 100, 100) : 0;

  return (
    <div>
      <PageHeader
        eyebrow={monthLabel()}
        title="Orçamentos"
        description="Defina limites por categoria e receba sinais antes de gastar além do planejado."
        action={
          <Button onClick={() => setCreating(!creating)}>
            <Plus size={17} /> Novo limite
          </Button>
        }
      />
      {create.error && <ErrorNotice message={create.error.message} />}
      {creating && (
        <Card className="inline-create">
          <form onSubmit={handleSubmit((data) => create.mutate(data))}>
            <label className="field">
              Categoria
              <select {...register('categoryId', { required: true })}>
                <option value="">Selecione</option>
                {categories.data
                  ?.filter(
                    (category) =>
                      category.type === 'EXPENSE' &&
                      !query.data?.some((budget) => budget.categoryId === category.id),
                  )
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Limite mensal
              <input
                inputMode="decimal"
                placeholder="R$ 0,00"
                {...register('limit', { required: true })}
              />
            </label>
            <label className="field">
              Alerta em (%)
              <input
                type="number"
                min="1"
                max="100"
                {...register('alertPercentage', { valueAsNumber: true })}
              />
            </label>
            <div className="inline-create__actions">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={create.isPending}>
                Criar orçamento
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Card className="budget-overview">
        <div className="budget-overview__copy">
          <span className="metric-icon metric-icon--purple">
            <Target size={20} />
          </span>
          <div>
            <small>Planejamento do mês</small>
            <strong>
              {formatMoney(totalSpent, hiddenValues)}{' '}
              <i>de {formatMoney(totalLimit, hiddenValues)}</i>
            </strong>
            <span>{used.toFixed(0)}% do total planejado foi utilizado</span>
          </div>
        </div>
        <div
          className="radial-progress"
          style={{ '--progress': `${used * 3.6}deg` } as CSSProperties}
        >
          <span>
            {used.toFixed(0)}
            <small>%</small>
          </span>
        </div>
      </Card>
      {query.isError && <ErrorNotice message="Não foi possível carregar seus orçamentos." />}
      {query.isLoading ? (
        <div className="budget-grid">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="budget-skeleton" />
          ))}
        </div>
      ) : query.data?.length ? (
        <div className="budget-grid">
          {query.data.map((budget) => {
            const alert = budget.percentage >= budget.alertPercentage;
            return (
              <Card className={`budget-card ${alert ? 'budget-card--alert' : ''}`} key={budget.id}>
                <div className="budget-card__top">
                  <span
                    className="category-color"
                    style={{ background: budget.category.color ?? '#6657d9' }}
                  >
                    <Gauge size={17} />
                  </span>
                  <button
                    onClick={() => remove.mutate(budget.id)}
                    aria-label={`Excluir orçamento de ${budget.category.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <h2>{budget.category.name}</h2>
                <div className="budget-values">
                  <strong>{formatMoney(budget.spentCents, hiddenValues)}</strong>
                  <span>de {formatMoney(budget.limitAmountCents, hiddenValues)}</span>
                </div>
                <div className="progress-track">
                  <i
                    style={{
                      width: `${Math.min(budget.percentage, 100)}%`,
                      background: alert ? '#ec795c' : (budget.category.color ?? '#6657d9'),
                    }}
                  />
                </div>
                <div className="budget-card__footer">
                  <span>{budget.percentage.toFixed(0)}% usado</span>
                  <span>
                    {formatMoney(
                      Math.max(budget.limitAmountCents - budget.spentCents, 0),
                      hiddenValues,
                    )}{' '}
                    disponível
                  </span>
                </div>
                {alert && (
                  <p className="budget-alert">
                    <CircleAlert size={15} /> Você atingiu o alerta de {budget.alertPercentage}%.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={<Target size={28} />}
          title="Planeje sem complicação"
          description="Crie um limite para cada categoria importante e acompanhe o progresso ao longo do mês."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus size={17} /> Criar primeiro orçamento
            </Button>
          }
        />
      )}
    </div>
  );
}
