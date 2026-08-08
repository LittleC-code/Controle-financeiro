import { Landmark, Link2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { Button, Card } from './ui';

interface SyncPluggyItemResponse {
  itemId: string;
  status: string;
  connectorId: number | null;
  accountsImported: number;
  transactionsImported: number;
}

interface Notice {
  message: string;
  tone: 'error' | 'success';
}

export function OpenFinanceConnect() {
  const queryClient = useQueryClient();
  const [itemId, setItemId] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>();

  async function importItem() {
    const normalizedItemId = itemId.trim();
    if (!normalizedItemId) {
      setNotice({ message: 'Informe o Item ID da conexão do Meu Pluggy.', tone: 'error' });
      return;
    }

    setLoading(true);
    setNotice(undefined);
    try {
      const result = await api.post<SyncPluggyItemResponse>('/pluggy/items/sync', {
        itemId: normalizedItemId,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['summary'] }),
        queryClient.invalidateQueries({ queryKey: ['evolution'] }),
        queryClient.invalidateQueries({ queryKey: ['categories-report'] }),
      ]);
      setItemId('');
      setNotice({
        message: `Conexão importada: ${result.accountsImported} contas e ${result.transactionsImported} lançamentos sincronizados. Status: ${result.status}.`,
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        message:
          error instanceof Error
            ? error.message
            : 'Não foi possível importar a conexão do Meu Pluggy.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="open-finance-card">
      <span className="open-finance-card__icon" aria-hidden="true">
        <Landmark size={22} />
      </span>
      <div className="open-finance-card__copy">
        <h2>Conecte seu banco com Meu Pluggy</h2>
        <p>
          Conecte a conta em meu.pluggy.ai, vincule-a à Pluggy Demo App e cole aqui o Item ID da
          conexão.
        </p>
      </div>
      <div className="open-finance-card__action">
        <label className="field">
          Item ID
          <input
            value={itemId}
            onChange={(event) => setItemId(event.target.value)}
            placeholder="UUID da conexão Pluggy"
            autoComplete="off"
            spellCheck={false}
            aria-label="Item ID do Meu Pluggy"
          />
        </label>
        <Button
          type="button"
          variant="secondary"
          loading={loading}
          onClick={() => void importItem()}
        >
          <Link2 size={17} /> Importar conexão
        </Button>
      </div>

      {notice && (
        <p
          className={`open-finance-card__notice ${
            notice.tone === 'error' ? 'open-finance-card__notice--error' : ''
          }`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.message}
        </p>
      )}
    </Card>
  );
}
