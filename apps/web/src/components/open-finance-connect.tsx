import { Landmark, Link2 } from 'lucide-react';
import { PluggyConnect } from 'react-pluggy-connect';
import { useState } from 'react';
import { api } from '../lib/api';
import { Button, Card } from './ui';

interface ConnectTokenResponse {
  accessToken: string;
}

interface Notice {
  message: string;
  tone: 'error' | 'success';
}

export function OpenFinanceConnect() {
  const [connectToken, setConnectToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>();

  async function openConnect() {
    setLoading(true);
    setNotice(undefined);

    try {
      const data = await api.post<ConnectTokenResponse>('/connect-token');
      if (!data.accessToken) throw new Error('O servidor não retornou um Connect Token válido.');
      setConnectToken(data.accessToken);
    } catch (error) {
      setNotice({
        message:
          error instanceof Error ? error.message : 'Não foi possível iniciar o Open Finance.',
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
        <h2>Conecte seu banco com Open Finance</h2>
        <p>A autorização acontece no ambiente seguro da instituição e pode ser revogada.</p>
      </div>
      <div className="open-finance-card__action">
        <Button
          type="button"
          variant="secondary"
          loading={loading}
          disabled={Boolean(connectToken)}
          onClick={() => void openConnect()}
        >
          <Link2 size={17} /> Conectar banco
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

      {connectToken && (
        <PluggyConnect
          connectToken={connectToken}
          includeSandbox={import.meta.env.DEV}
          language="pt"
          onClose={() => setConnectToken('')}
          onSuccess={({ item }) => {
            console.info('Conta conectada à Pluggy.', { itemId: item.id });
            setConnectToken('');
            setNotice({ message: 'Instituição conectada com sucesso.', tone: 'success' });
          }}
          onError={({ message }) => {
            setNotice({ message: message || 'A conexão com a instituição falhou.', tone: 'error' });
          }}
          onLoadError={(error) => {
            setConnectToken('');
            setNotice({ message: error.message, tone: 'error' });
          }}
        />
      )}
    </Card>
  );
}
