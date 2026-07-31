import type { Account, Category } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pause, Play, Plus, Repeat2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatMoney, moneyToCents } from '../lib/format';

interface RecurringItem {
  id: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amountCents: number;
  transactionType: 'INCOME' | 'EXPENSE';
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  nextGenerationDate: string;
  isActive: boolean;
  account: Account;
  category: Category | null;
}
interface RecurringForm {
  description: string;
  amount: string;
  accountId: string;
  categoryId: string;
  transactionType: 'INCOME' | 'EXPENSE';
  frequency: RecurringItem['frequency'];
  startDate: string;
}
const frequencyLabels = { DAILY: 'Diária', WEEKLY: 'Semanal', MONTHLY: 'Mensal', YEARLY: 'Anual' };

export function RecurringPage() {
  const [creating, setCreating] = useState(false);
  const { hiddenValues } = usePreferences();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['recurring'],
    queryFn: () => api.get<RecurringItem[]>('/recurring-transactions'),
  });
  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: () => api.get<Account[]>('/accounts'),
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
  });
  const { register, handleSubmit, reset, watch } = useForm<RecurringForm>({
    defaultValues: {
      transactionType: 'EXPENSE',
      frequency: 'MONTHLY',
      startDate: new Date().toISOString().slice(0, 10),
    },
  });
  const type = watch('transactionType');
  const create = useMutation({
    mutationFn: (form: RecurringForm) =>
      api.post('/recurring-transactions', {
        ...form,
        amountCents: moneyToCents(form.amount),
        amount: undefined,
        categoryId: form.categoryId || undefined,
        interval: 1,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['recurring'] });
      reset();
      setCreating(false);
    },
  });
  const toggle = useMutation({
    mutationFn: (item: RecurringItem) =>
      api.patch(`/recurring-transactions/${item.id}`, { isActive: !item.isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring'] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/recurring-transactions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring'] }),
  });
  const generate = useMutation({
    mutationFn: () => api.post<{ generated: number }>('/recurring-transactions/generate-due'),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recurring'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]);
    },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Automação"
        title="Recorrências"
        description="Programe lançamentos repetidos e não dependa da memória todo mês."
        action={
          <div className="header-actions">
            <Button
              variant="secondary"
              onClick={() => generate.mutate()}
              loading={generate.isPending}
            >
              <CalendarClock size={17} /> Gerar pendentes
            </Button>
            <Button onClick={() => setCreating(!creating)}>
              <Plus size={17} /> Nova recorrência
            </Button>
          </div>
        }
      />
      {create.error && <ErrorNotice message={create.error.message} />}
      {creating && (
        <Card className="inline-create inline-create--wide">
          <form onSubmit={handleSubmit((data) => create.mutate(data))}>
            <label className="field">
              Descrição
              <input
                autoFocus
                placeholder="Ex.: Aluguel"
                {...register('description', { required: true })}
              />
            </label>
            <label className="field">
              Valor
              <input
                inputMode="decimal"
                placeholder="R$ 0,00"
                {...register('amount', { required: true })}
              />
            </label>
            <label className="field">
              Tipo
              <select {...register('transactionType')}>
                <option value="EXPENSE">Despesa</option>
                <option value="INCOME">Receita</option>
              </select>
            </label>
            <label className="field">
              Conta
              <select {...register('accountId', { required: true })}>
                <option value="">Selecione</option>
                {accounts.data?.map((account) => (
                  <option value={account.id} key={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Categoria
              <select {...register('categoryId')}>
                <option value="">Sem categoria</option>
                {categories.data
                  ?.filter((category) => category.type === type)
                  .map((category) => (
                    <option value={category.id} key={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Frequência
              <select {...register('frequency')}>
                <option value="DAILY">Diária</option>
                <option value="WEEKLY">Semanal</option>
                <option value="MONTHLY">Mensal</option>
                <option value="YEARLY">Anual</option>
              </select>
            </label>
            <label className="field">
              Começa em
              <input type="date" {...register('startDate')} />
            </label>
            <div className="inline-create__actions">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={create.isPending}>
                Criar recorrência
              </Button>
            </div>
          </form>
        </Card>
      )}
      {generate.data && (
        <div className="success-notice">
          {generate.data.generated} lançamento(s) pendente(s) gerado(s) com segurança.
        </div>
      )}
      {query.isError && <ErrorNotice message="Não foi possível carregar as recorrências." />}
      {query.isLoading ? (
        <div className="recurring-list">
          <Skeleton className="large-card-skeleton" />
        </div>
      ) : query.data?.length ? (
        <div className="recurring-list">
          {query.data.map((item) => (
            <Card key={item.id} className="recurring-card">
              <span
                className={`recurring-card__icon ${item.transactionType === 'INCOME' ? 'income' : ''}`}
              >
                <Repeat2 size={20} />
              </span>
              <div className="recurring-card__main">
                <div>
                  <h2>{item.description}</h2>
                  <span>
                    {item.account.name} · {item.category?.name ?? 'Sem categoria'}
                  </span>
                </div>
                <div>
                  <strong>{formatMoney(item.amountCents, hiddenValues)}</strong>
                  <span>{frequencyLabels[item.frequency]}</span>
                </div>
              </div>
              <div className="recurring-card__next">
                <small>Próximo lançamento</small>
                <strong>{formatDate(item.nextGenerationDate)}</strong>
              </div>
              <span
                className={`status-pill ${item.isActive ? 'status-pill--paid' : 'status-pill--canceled'}`}
              >
                {item.isActive ? 'Ativa' : 'Pausada'}
              </span>
              <div className="row-actions">
                <button
                  onClick={() => toggle.mutate(item)}
                  aria-label={item.isActive ? 'Pausar' : 'Ativar'}
                >
                  {item.isActive ? <Pause size={16} /> : <Play size={16} />}
                </button>
                <button onClick={() => remove.mutate(item.id)} aria-label="Excluir">
                  <Trash2 size={16} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Repeat2 size={28} />}
          title="Automatize o que se repete"
          description="Cadastre salário, aluguel, assinaturas e outros lançamentos recorrentes."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus size={17} /> Criar recorrência
            </Button>
          }
        />
      )}
    </div>
  );
}
