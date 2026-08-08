import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';

interface BackupItem {
  id: string;
  checksum: string;
  applicationVersion: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'RESTORED';
  createdAt: string;
}

export function DataPage({ mode }: { mode: 'import' | 'export' | 'backup' }) {
  if (mode === 'import') return <ImportSection />;
  if (mode === 'export') return <ExportSection />;
  return <BackupSection />;
}

function ExportSection() {
  const download = (format: 'csv' | 'json') => {
    const anchor = document.createElement('a');
    anchor.href = api.downloadUrl(`/exports/${format}`);
    anchor.download = `orbe-dados.${format}`;
    anchor.click();
  };
  return (
    <div>
      <PageHeader
        eyebrow="Portabilidade"
        title="Exportar dados"
        description="Leve uma cópia dos seus lançamentos em formatos abertos e fáceis de consultar."
      />
      <div className="data-options">
        <Card className="data-option">
          <span className="data-option__icon">
            <FileSpreadsheet size={26} />
          </span>
          <div>
            <h2>Planilha CSV</h2>
            <p>Ideal para abrir no Excel, Google Sheets ou ferramentas de análise.</p>
            <ul>
              <li>Lançamentos em linhas e colunas</li>
              <li>Compatível com UTF-8</li>
              <li>Valores preservados em centavos</li>
            </ul>
          </div>
          <Button onClick={() => download('csv')}>
            <Download size={17} /> Baixar CSV
          </Button>
        </Card>
        <Card className="data-option">
          <span className="data-option__icon data-option__icon--purple">
            <FileJson size={26} />
          </span>
          <div>
            <h2>Arquivo JSON</h2>
            <p>Cópia estruturada para migração, auditoria ou integração técnica.</p>
            <ul>
              <li>Contas e categorias</li>
              <li>Transações e transferências</li>
              <li>Recorrências e orçamentos</li>
            </ul>
          </div>
          <Button variant="secondary" onClick={() => download('json')}>
            <Download size={17} /> Baixar JSON
          </Button>
        </Card>
      </div>
      <Card className="security-callout">
        <ShieldCheck size={22} />
        <div>
          <strong>Exportação protegida</strong>
          <p>O arquivo é gerado somente após autenticação e contém apenas os dados da sua conta.</p>
        </div>
      </Card>
    </div>
  );
}

function ImportSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [success, setSuccess] = useState('');
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Selecione um arquivo.');
      if (file.size > 10 * 1024 * 1024) throw new Error('O arquivo deve ter no máximo 10 MB.');
      const content = await file.text();
      return file.name.toLowerCase().endsWith('.json')
        ? api.post<{ imported: number }>('/imports/json', JSON.parse(content))
        : api.post<{ imported: number }>('/imports/csv', { csv: content, delimiter: ',' });
    },
    onSuccess: async (result) => {
      setSuccess(`${result.imported} lançamento(s) importado(s).`);
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
  return (
    <div>
      <PageHeader
        eyebrow="Portabilidade"
        title="Importar dados"
        description="Traga lançamentos de outro sistema com validação antes da gravação."
      />
      {mutation.error && <ErrorNotice message={mutation.error.message} />}
      {success && <div className="success-notice">{success}</div>}
      <Card className="import-card">
        <button type="button" className="drop-zone" onClick={() => fileRef.current?.click()}>
          <span>
            <Upload size={27} />
          </span>
          <strong>{file ? file.name : 'Selecione um arquivo CSV ou JSON'}</strong>
          <small>{file ? `${(file.size / 1024).toFixed(1)} KB` : 'Tamanho máximo: 10 MB'}</small>
        </button>
        <input
          ref={fileRef}
          hidden
          type="file"
          accept=".csv,.json,text/csv,application/json"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setSuccess('');
          }}
        />
        <div className="import-rules">
          <h3>Antes de importar</h3>
          <ol>
            <li>Contas e categorias referenciadas devem pertencer à sua conta.</li>
            <li>Valores devem ser números inteiros em centavos.</li>
            <li>Registros inválidos serão rejeitados pelo servidor.</li>
          </ol>
        </div>
        <Button disabled={!file} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          <Upload size={17} /> Validar e importar
        </Button>
      </Card>
    </div>
  );
}

function BackupSection() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['backups'],
    queryFn: () => api.get<BackupItem[]>('/backups'),
  });
  const create = useMutation({
    mutationFn: () => api.post('/backups'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['backups'] }),
  });
  const restore = useMutation({
    mutationFn: (id: string) => api.post(`/backups/${id}/restore`),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
  const doRestore = (id: string) => {
    if (
      window.confirm(
        'Restaurar este backup substituirá os dados financeiros atuais. Deseja continuar?',
      )
    )
      restore.mutate(id);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Proteção"
        title="Backups"
        description="Crie pontos de recuperação com checksum e restaure seus dados quando necessário."
        action={
          <Button onClick={() => create.mutate()} loading={create.isPending}>
            <DatabaseBackup size={17} /> Criar backup agora
          </Button>
        }
      />
      {(create.error || restore.error) && (
        <ErrorNotice message={(create.error ?? restore.error)?.message ?? 'Falha no backup.'} />
      )}
      {restore.isSuccess && (
        <div className="success-notice">
          Backup restaurado. Os saldos e lançamentos foram recalculados.
        </div>
      )}
      <Card className="backup-summary">
        <span className="metric-icon metric-icon--purple">
          <ShieldCheck size={22} />
        </span>
        <div>
          <h2>Seus pontos de recuperação</h2>
          <p>
            Cada backup contém somente os seus dados, tem integridade verificada por SHA-256 e não
            fica publicamente acessível.
          </p>
        </div>
        <span className="backup-count">
          {query.data?.length ?? 0}
          <small>backups</small>
        </span>
      </Card>
      {query.isLoading ? (
        <Skeleton className="large-card-skeleton" />
      ) : query.data?.length ? (
        <Card className="backup-list">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Histórico</span>
              <h2>Backups disponíveis</h2>
            </div>
            <History size={20} />
          </div>
          {query.data.map((backup) => (
            <div className="backup-row" key={backup.id}>
              <span className="backup-row__icon">
                <DatabaseBackup size={19} />
              </span>
              <div>
                <strong>Backup de {formatDate(backup.createdAt)}</strong>
                <span>
                  Versão {backup.applicationVersion} · checksum {backup.checksum.slice(0, 10)}…
                </span>
              </div>
              <span
                className={`status-pill status-pill--${backup.status === 'COMPLETED' ? 'paid' : 'pending'}`}
              >
                {backup.status === 'COMPLETED'
                  ? 'Disponível'
                  : backup.status === 'RESTORED'
                    ? 'Restaurado'
                    : backup.status}
              </span>
              <Button
                variant="ghost"
                onClick={() => doRestore(backup.id)}
                loading={restore.isPending}
              >
                <RotateCcw size={16} /> Restaurar
              </Button>
            </div>
          ))}
        </Card>
      ) : (
        <EmptyState
          icon={<DatabaseBackup size={28} />}
          title="Nenhum backup criado"
          description="Crie seu primeiro ponto de recuperação antes de fazer alterações importantes."
          action={
            <Button onClick={() => create.mutate()}>
              <DatabaseBackup size={17} /> Criar backup
            </Button>
          }
        />
      )}
    </div>
  );
}
