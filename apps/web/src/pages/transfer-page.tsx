import type { Account } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorNotice, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { moneyToCents } from '../lib/format';

interface TransferForm {
  sourceAccountId: string;
  destinationAccountId: string;
  amount: string;
  transactionDate: string;
  description: string;
}

export function TransferPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [completed, setCompleted] = useState(false);
  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: () => api.get<Account[]>('/accounts'),
  });
  const { register, handleSubmit, watch } = useForm<TransferForm>({
    defaultValues: { transactionDate: new Date().toISOString().slice(0, 10) },
  });
  const source = watch('sourceAccountId');
  const mutation = useMutation({
    mutationFn: (form: TransferForm) =>
      api.post(
        '/transfers',
        { ...form, amountCents: moneyToCents(form.amount), amount: undefined, status: 'COMPLETED' },
        { 'Idempotency-Key': crypto.randomUUID() },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setCompleted(true);
    },
  });
  if (accounts.data && accounts.data.length < 2)
    return (
      <EmptyState
        icon={<ArrowRightLeft size={28} />}
        title="Você precisa de duas contas"
        description="Cadastre pelo menos duas contas financeiras para fazer uma transferência."
      />
    );
  if (completed)
    return (
      <Card className="transfer-success">
        <span>
          <CheckCircle2 size={34} />
        </span>
        <h1>Transferência concluída</h1>
        <p>Os saldos das duas contas foram atualizados na mesma operação.</p>
        <Button onClick={() => navigate('/contas')}>Ver minhas contas</Button>
      </Card>
    );
  return (
    <div className="form-page">
      <button className="back-link" onClick={() => navigate(-1)}>
        <ArrowLeft size={17} /> Voltar
      </button>
      <PageHeader
        eyebrow="Entre suas contas"
        title="Nova transferência"
        description="O valor sai da conta de origem e entra no destino de forma atômica."
      />
      {mutation.error && <ErrorNotice message={mutation.error.message} />}
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="transaction-form">
        <Card className="form-card">
          <div className="transfer-route">
            <label className="field">
              Sai de
              <select {...register('sourceAccountId', { required: true })}>
                <option value="">Selecione a origem</option>
                {accounts.data?.map((account) => (
                  <option value={account.id} key={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
            <span>
              <ArrowRight size={20} />
            </span>
            <label className="field">
              Vai para
              <select {...register('destinationAccountId', { required: true })}>
                <option value="">Selecione o destino</option>
                {accounts.data
                  ?.filter((account) => account.id !== source)
                  .map((account) => (
                    <option value={account.id} key={account.id}>
                      {account.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="form-grid">
            <label className="field field--amount">
              Valor
              <span className="money-input">
                <i>R$</i>
                <input
                  inputMode="decimal"
                  placeholder="0,00"
                  {...register('amount', { required: true })}
                />
              </span>
            </label>
            <label className="field">
              Data
              <input type="date" {...register('transactionDate')} />
            </label>
            <label className="field field--full">
              Descrição
              <input placeholder="Ex.: Reserva do mês" {...register('description')} />
            </label>
          </div>
        </Card>
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Confirmar transferência
          </Button>
        </div>
      </form>
    </div>
  );
}
