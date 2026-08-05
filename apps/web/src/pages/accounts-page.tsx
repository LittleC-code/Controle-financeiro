import type { Account } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  Wallet,
  ArrowLeftRight,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { usePreferences } from '../app/preferences-context';
import { OpenFinanceConnect } from '../components/open-finance-connect';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatMoney, moneyToCents } from '../lib/format';

interface AccountForm {
  name: string;
  type: Account['type'];
  initialBalance: string;
  color: string;
}
const accountIcons = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  CASH: Banknote,
  CREDIT_CARD: CreditCard,
  INVESTMENT: Wallet,
};
const accountLabels = {
  CHECKING: 'Conta corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de crédito',
  INVESTMENT: 'Investimento',
};

export function AccountsPage() {
  const [creating, setCreating] = useState(false);
  const { hiddenValues } = usePreferences();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['accounts'],
    queryFn: () => api.get<Account[]>('/accounts'),
  });
  const { register, handleSubmit, reset } = useForm<AccountForm>({
    defaultValues: { type: 'CHECKING', initialBalance: '0,00', color: '#6657d9' },
  });
  const create = useMutation({
    mutationFn: (form: AccountForm) =>
      api.post('/accounts', {
        ...form,
        initialBalanceCents: moneyToCents(form.initialBalance),
        initialBalance: undefined,
        icon: form.type.toLowerCase(),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] });
      reset();
      setCreating(false);
    },
  });
  const total = query.data?.reduce((sum, account) => sum + account.currentBalanceCents, 0) ?? 0;

  return (
    <div>
      <PageHeader
        eyebrow="Seu patrimônio"
        title="Contas"
        description="Centralize bancos, carteira e investimentos sem misturar os saldos."
        action={
          <div className="header-actions">
            <Link to="/transferencias" className="button button--secondary">
              <ArrowLeftRight size={17} /> Transferir
            </Link>
            <Button onClick={() => setCreating(!creating)}>
              <Plus size={17} /> Nova conta
            </Button>
          </div>
        }
      />
      {create.error && <ErrorNotice message={create.error.message} />}
      {creating && (
        <Card className="inline-create">
          <form onSubmit={handleSubmit((data) => create.mutate(data))}>
            <label className="field">
              Nome
              <input
                autoFocus
                placeholder="Ex.: Conta principal"
                {...register('name', { required: true })}
              />
            </label>
            <label className="field">
              Tipo
              <select {...register('type')}>
                {Object.entries(accountLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Saldo inicial
              <input inputMode="decimal" {...register('initialBalance')} />
            </label>
            <label className="field field--color">
              Cor
              <input type="color" {...register('color')} />
            </label>
            <div className="inline-create__actions">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={create.isPending}>
                Criar conta
              </Button>
            </div>
          </form>
        </Card>
      )}
      <OpenFinanceConnect />
      <Card className="accounts-total">
        <div>
          <span>Saldo consolidado</span>
          <strong>{formatMoney(total, hiddenValues)}</strong>
          <small>
            Somando {query.data?.length ?? 0}{' '}
            {(query.data?.length ?? 0) === 1 ? 'conta ativa' : 'contas ativas'}
          </small>
        </div>
        <div className="accounts-orbit">
          <span />
          <i />
          <i />
        </div>
      </Card>
      {query.isError && (
        <ErrorNotice
          message="Não foi possível carregar suas contas."
          onRetry={() => query.refetch()}
        />
      )}
      {query.isLoading ? (
        <div className="account-grid">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="account-card-skeleton" />
          ))}
        </div>
      ) : query.data?.length ? (
        <div className="account-grid">
          {query.data.map((account) => {
            const Icon = accountIcons[account.type];
            return (
              <Card className="account-card" key={account.id}>
                <div className="account-card__top">
                  <span
                    className="account-card__icon"
                    style={{
                      background: `${account.color ?? '#6657d9'}18`,
                      color: account.color ?? '#6657d9',
                    }}
                  >
                    <Icon size={21} />
                  </span>
                  <span className={`status-dot ${account.isActive ? 'active' : ''}`}>
                    {account.isActive ? 'Ativa' : 'Inativa'}
                  </span>
                </div>
                <div>
                  <small>{accountLabels[account.type]}</small>
                  <h2>{account.name}</h2>
                </div>
                <strong>{formatMoney(account.currentBalanceCents, hiddenValues)}</strong>
                <span className="account-card__currency">
                  Saldo disponível · {account.currency}
                </span>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={<Landmark size={28} />}
          title="Nenhuma conta cadastrada"
          description="Crie sua primeira conta para começar a organizar receitas e despesas."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus size={17} /> Criar primeira conta
            </Button>
          }
        />
      )}
    </div>
  );
}
