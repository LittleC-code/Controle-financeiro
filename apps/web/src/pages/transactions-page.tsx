import { zodResolver } from '@hookform/resolvers/zod';
import type { Account, Category, Paginated, Transaction } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatMoney, moneyToCents } from '../lib/format';

interface EditableTransaction extends Transaction {
  version: number;
}

const transactionFormSchema = z.object({
  transactionType: z.enum(['INCOME', 'EXPENSE']),
  description: z.string().trim().min(2, 'Informe uma descrição.').max(160),
  amount: z
    .string()
    .min(1, 'Informe o valor.')
    .refine((value) => moneyToCents(value) > 0, 'Informe um valor válido.'),
  accountId: z.string().uuid('Selecione uma conta.'),
  categoryId: z.string().optional(),
  transactionDate: z.string().min(1),
  dueDate: z.string().optional(),
  status: z.enum(['PENDING', 'PAID', 'CANCELED']),
  paymentMethod: z.string().optional(),
  notes: z.string().max(1000).optional(),
  installmentTotal: z.number().int().min(1).max(360),
});
type TransactionForm = z.infer<typeof transactionFormSchema>;

export function TransactionsPage({
  trashOnly = false,
  installmentsOnly = false,
}: {
  trashOnly?: boolean;
  installmentsOnly?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { hiddenValues } = usePreferences();
  const page = Number(params.get('page') ?? 1);
  const search = params.get('search') ?? '';
  const status = params.get('status') ?? '';
  const type = params.get('type') ?? '';
  const queryString = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (search) queryString.set('search', search);
  if (status) queryString.set('status', status);
  if (type) queryString.set('type', type);
  if (trashOnly) queryString.set('deleted', '1');

  const query = useQuery({
    queryKey: ['transactions', queryString.toString(), installmentsOnly],
    queryFn: () => api.get<Paginated<EditableTransaction>>(`/transactions?${queryString}`),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/transactions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  });
  const restore = useMutation({
    mutationFn: (id: string) => api.post(`/transactions/${id}/restore`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  });
  const items = installmentsOnly
    ? query.data?.data.filter((item) => item.installmentTotal && item.installmentTotal > 1)
    : query.data?.data;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div>
      <PageHeader
        eyebrow={
          trashOnly ? 'Recuperação' : installmentsOnly ? 'Compromissos futuros' : 'Movimentações'
        }
        title={trashOnly ? 'Lixeira' : installmentsOnly ? 'Parcelamentos' : 'Transações'}
        description={
          trashOnly
            ? 'Restaure lançamentos removidos por engano.'
            : installmentsOnly
              ? 'Acompanhe suas compras parceladas e parcelas futuras.'
              : 'Encontre, filtre e gerencie tudo que entra e sai.'
        }
        action={
          !trashOnly && (
            <Link to="/transacoes/nova" className="button button--primary">
              <Plus size={18} /> Novo lançamento
            </Link>
          )
        }
      />
      {!trashOnly && (
        <Card className="filter-bar">
          <label className="search-field">
            <Search size={18} />
            <input
              aria-label="Pesquisar transações"
              placeholder="Buscar por descrição..."
              value={search}
              onChange={(event) => updateParam('search', event.target.value)}
            />
          </label>
          <div className="filter-bar__selects">
            <span>
              <Filter size={16} /> Filtrar
            </span>
            <select
              aria-label="Filtrar por tipo"
              value={type}
              onChange={(event) => updateParam('type', event.target.value)}
            >
              <option value="">Todos os tipos</option>
              <option value="INCOME">Receitas</option>
              <option value="EXPENSE">Despesas</option>
            </select>
            <select
              aria-label="Filtrar por status"
              value={status}
              onChange={(event) => updateParam('status', event.target.value)}
            >
              <option value="">Todos os status</option>
              <option value="PAID">Realizados</option>
              <option value="PENDING">Pendentes</option>
              <option value="CANCELED">Cancelados</option>
            </select>
          </div>
        </Card>
      )}
      {query.isError && (
        <ErrorNotice
          message="Não foi possível carregar os lançamentos."
          onRetry={() => query.refetch()}
        />
      )}
      <Card className="table-card">
        {query.isLoading ? (
          <div className="table-loading">
            {Array.from({ length: 7 }, (_, index) => (
              <Skeleton key={index} className="transaction-skeleton" />
            ))}
          </div>
        ) : items?.length ? (
          <>
            <div className="data-table" role="table" aria-label="Lista de transações">
              <div className="data-table__head" role="row">
                <span>Descrição</span>
                <span>Data</span>
                <span>Conta</span>
                <span>Status</span>
                <span>Valor</span>
                <span aria-label="Ações" />
              </div>
              {items.map((item) => (
                <div className="data-table__row" role="row" key={item.id}>
                  <div className="transaction-cell">
                    <span
                      className={`transaction-row__icon ${item.transactionType === 'INCOME' ? 'income' : ''}`}
                    >
                      {item.transactionType === 'INCOME' ? (
                        <ArrowUpRight size={18} />
                      ) : (
                        <ArrowDownLeft size={18} />
                      )}
                    </span>
                    <div>
                      <strong>{item.description}</strong>
                      <span>
                        {item.category?.name ?? 'Sem categoria'}
                        {item.installmentTotal
                          ? ` · ${item.installmentNumber}/${item.installmentTotal}`
                          : ''}
                      </span>
                    </div>
                  </div>
                  <span className="date-cell">
                    <Calendar size={15} /> {formatDate(item.transactionDate)}
                  </span>
                  <span>{item.account?.name}</span>
                  <span>
                    <i className={`status-pill status-pill--${item.status.toLowerCase()}`}>
                      {item.status === 'PAID'
                        ? 'Realizado'
                        : item.status === 'PENDING'
                          ? 'Pendente'
                          : 'Cancelado'}
                    </i>
                  </span>
                  <strong
                    className={
                      item.transactionType === 'INCOME' ? 'money-positive' : 'money-negative'
                    }
                  >
                    {item.transactionType === 'INCOME' ? '+' : '−'}{' '}
                    {formatMoney(item.amountCents, hiddenValues)}
                  </strong>
                  <div className="row-actions">
                    {trashOnly ? (
                      <button
                        onClick={() => restore.mutate(item.id)}
                        aria-label={`Restaurar ${item.description}`}
                      >
                        <RotateCcw size={17} />
                      </button>
                    ) : (
                      <>
                        <Link
                          to={`/transacoes/${item.id}`}
                          aria-label={`Editar ${item.description}`}
                        >
                          <Pencil size={16} />
                        </Link>
                        <button
                          onClick={() => remove.mutate(item.id)}
                          aria-label={`Excluir ${item.description}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="mobile-transaction-cards">
              {items.map((item) => (
                <article key={item.id} className="mobile-transaction-card">
                  <Link to={`/transacoes/${item.id}`}>
                    <div className="transaction-cell">
                      <span
                        className={`transaction-row__icon ${item.transactionType === 'INCOME' ? 'income' : ''}`}
                      >
                        <ReceiptText size={18} />
                      </span>
                      <div>
                        <strong>{item.description}</strong>
                        <span>
                          {item.category?.name ?? 'Sem categoria'} ·{' '}
                          {formatDate(item.transactionDate)}
                        </span>
                      </div>
                    </div>
                    <strong
                      className={
                        item.transactionType === 'INCOME' ? 'money-positive' : 'money-negative'
                      }
                    >
                      {item.transactionType === 'INCOME' ? '+' : '−'}{' '}
                      {formatMoney(item.amountCents, hiddenValues)}
                    </strong>
                  </Link>
                  <div>
                    <span className={`status-pill status-pill--${item.status.toLowerCase()}`}>
                      {item.status === 'PAID' ? 'Realizado' : 'Pendente'}
                    </span>
                    {trashOnly ? (
                      <button onClick={() => restore.mutate(item.id)}>
                        <RotateCcw size={16} /> Restaurar
                      </button>
                    ) : (
                      <button onClick={() => remove.mutate(item.id)}>
                        <Trash2 size={16} /> Excluir
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {query.data && query.data.meta.totalPages > 1 && (
              <div className="pagination">
                <button disabled={page <= 1} onClick={() => updateParam('page', String(page - 1))}>
                  <ChevronLeft size={17} />
                </button>
                <span>
                  Página {page} de {query.data.meta.totalPages}
                </span>
                <button
                  disabled={page >= query.data.meta.totalPages}
                  onClick={() => updateParam('page', String(page + 1))}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            icon={<ReceiptText size={28} />}
            title={
              trashOnly
                ? 'A lixeira está vazia'
                : installmentsOnly
                  ? 'Nenhum parcelamento'
                  : 'Seu histórico começa aqui'
            }
            description={
              trashOnly
                ? 'Lançamentos excluídos aparecerão aqui.'
                : 'Cadastre uma receita ou despesa para começar a acompanhar seu mês.'
            }
            action={
              !trashOnly && (
                <Link to="/transacoes/nova" className="button button--primary">
                  <Plus size={17} /> Adicionar lançamento
                </Link>
              )
            }
          />
        )}
      </Card>
    </div>
  );
}

export function TransactionFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const editing = Boolean(id);
  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: () => api.get<Account[]>('/accounts'),
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
  });
  const item = useQuery({
    queryKey: ['transaction', id],
    queryFn: () => api.get<EditableTransaction>(`/transactions/${id}`),
    enabled: editing,
  });
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<TransactionForm>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      transactionType: 'EXPENSE',
      status: 'PAID',
      transactionDate: new Date().toISOString().slice(0, 10),
      installmentTotal: 1,
    },
  });
  const type = watch('transactionType');
  useEffect(() => {
    if (!item.data) return;
    reset({
      transactionType: item.data.transactionType,
      description: item.data.description,
      amount: (item.data.amountCents / 100).toFixed(2).replace('.', ','),
      accountId: item.data.accountId,
      categoryId: item.data.categoryId ?? '',
      transactionDate: item.data.transactionDate.slice(0, 10),
      dueDate: item.data.dueDate?.slice(0, 10) ?? '',
      status: item.data.status,
      paymentMethod: item.data.paymentMethod ?? '',
      notes: item.data.notes ?? '',
      installmentTotal: item.data.installmentTotal ?? 1,
    });
  }, [item.data, reset]);

  const mutation = useMutation({
    mutationFn: (form: TransactionForm) => {
      const payload = {
        ...form,
        amountCents: moneyToCents(form.amount),
        amount: undefined,
        categoryId: form.categoryId || null,
        dueDate: form.dueDate || null,
        paymentDate: form.status === 'PAID' ? form.transactionDate : null,
        paymentMethod: form.paymentMethod || null,
        notes: form.notes || null,
        ...(editing ? { version: item.data?.version } : {}),
      };
      return editing
        ? api.patch(`/transactions/${id}`, payload)
        : api.post('/transactions', payload, { 'Idempotency-Key': crypto.randomUUID() });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['summary'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
      ]);
      navigate('/transacoes');
    },
  });

  if (accounts.data && !accounts.data.length)
    return (
      <EmptyState
        icon={<Wallet size={28} />}
        title="Crie uma conta primeiro"
        description="Todo lançamento precisa estar ligado a uma conta financeira."
        action={
          <Link to="/contas" className="button button--primary">
            Criar conta
          </Link>
        }
      />
    );
  return (
    <div className="form-page">
      <button className="back-link" onClick={() => navigate(-1)}>
        <ArrowLeft size={17} /> Voltar
      </button>
      <PageHeader
        eyebrow={editing ? 'Editar movimentação' : 'Novo registro'}
        title={editing ? 'Editar lançamento' : 'Adicionar lançamento'}
        description="Preencha os dados abaixo. Valores financeiros são enviados e validados no servidor."
      />
      {mutation.error && <ErrorNotice message={mutation.error.message} />}
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="transaction-form">
        <Card className="form-card">
          <div className="segmented-control">
            <label>
              <input type="radio" value="EXPENSE" {...register('transactionType')} />
              <span>
                <ArrowDownLeft size={18} /> Despesa
              </span>
            </label>
            <label>
              <input type="radio" value="INCOME" {...register('transactionType')} />
              <span>
                <ArrowUpRight size={18} /> Receita
              </span>
            </label>
          </div>
          <div className="form-grid">
            <label className="field field--full">
              Descrição
              <input placeholder="Ex.: Mercado da semana" {...register('description')} />
              {errors.description && (
                <small className="field-error">{errors.description.message}</small>
              )}
            </label>
            <label className="field field--amount">
              Valor
              <span className="money-input">
                <i>R$</i>
                <input inputMode="decimal" placeholder="0,00" {...register('amount')} />
              </span>
              {errors.amount && <small className="field-error">{errors.amount.message}</small>}
            </label>
            <label className="field">
              Data
              <input type="date" {...register('transactionDate')} />
            </label>
            <label className="field">
              Conta
              <select {...register('accountId')}>
                <option value="">Selecione</option>
                {accounts.data?.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
              {errors.accountId && (
                <small className="field-error">{errors.accountId.message}</small>
              )}
            </label>
            <label className="field">
              Categoria
              <select {...register('categoryId')}>
                <option value="">Sem categoria</option>
                {categories.data
                  ?.filter((category) => category.type === type)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Status
              <select {...register('status')}>
                <option value="PAID">Realizado</option>
                <option value="PENDING">Pendente</option>
                <option value="CANCELED">Cancelado</option>
              </select>
            </label>
            <label className="field">
              Vencimento
              <input type="date" {...register('dueDate')} />
            </label>
            <label className="field">
              Forma de pagamento
              <select {...register('paymentMethod')}>
                <option value="">Não informado</option>
                <option value="PIX">Pix</option>
                <option value="Débito">Cartão de débito</option>
                <option value="Crédito">Cartão de crédito</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Boleto">Boleto</option>
              </select>
            </label>
            {!editing && (
              <label className="field">
                Número de parcelas
                <input
                  type="number"
                  min="1"
                  max="360"
                  {...register('installmentTotal', { valueAsNumber: true })}
                />
              </label>
            )}
            <label className="field field--full">
              Observações
              <textarea
                rows={4}
                placeholder="Informações opcionais sobre este lançamento"
                {...register('notes')}
              />
            </label>
          </div>
        </Card>
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {editing ? 'Salvar alterações' : 'Adicionar lançamento'}
          </Button>
        </div>
      </form>
    </div>
  );
}
