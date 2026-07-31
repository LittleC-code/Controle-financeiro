import type { UserProfile } from '@orbe/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  LockKeyhole,
  MonitorSmartphone,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  User,
  Wifi,
} from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../app/auth-context';
import { usePreferences } from '../app/preferences-context';
import { Button, Card, ErrorNotice, PageHeader } from '../components/ui';
import { api } from '../lib/api';

interface ProfileForm {
  name: string;
  currency: string;
  timezone: string;
}
interface PasswordForm {
  currentPassword: string;
  newPassword: string;
}

export function SettingsPage({ mode }: { mode: 'settings' | 'profile' }) {
  const { user } = useAuth();
  const { hiddenValues, toggleHiddenValues, theme, toggleTheme } = usePreferences();
  const queryClient = useQueryClient();
  const profileForm = useForm<ProfileForm>();
  const passwordForm = useForm<PasswordForm>();
  useEffect(() => {
    if (user)
      profileForm.reset({ name: user.name, currency: user.currency, timezone: user.timezone });
  }, [user, profileForm]);
  const update = useMutation({
    mutationFn: (data: ProfileForm) => api.patch<UserProfile>('/users/me', data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
  const password = useMutation({
    mutationFn: (data: PasswordForm) => api.post('/auth/change-password', data),
    onSuccess: () => passwordForm.reset(),
  });

  if (mode === 'profile')
    return (
      <div>
        <PageHeader
          eyebrow="Sua conta"
          title="Perfil"
          description="Mantenha suas preferências pessoais e regionais atualizadas."
        />
        {update.error && <ErrorNotice message={update.error.message} />}
        {update.isSuccess && <div className="success-notice">Perfil atualizado.</div>}
        <Card className="settings-card">
          <div className="settings-card__heading">
            <span>
              <User size={21} />
            </span>
            <div>
              <h2>Dados pessoais</h2>
              <p>O e-mail não pode ser alterado nesta versão.</p>
            </div>
          </div>
          <form
            onSubmit={profileForm.handleSubmit((data) => update.mutate(data))}
            className="settings-form"
          >
            <label className="field">
              Nome
              <input {...profileForm.register('name', { required: true })} />
            </label>
            <label className="field">
              E-mail
              <input disabled value={user?.email ?? ''} />
            </label>
            <label className="field">
              Moeda
              <select {...profileForm.register('currency')}>
                <option value="BRL">Real brasileiro (BRL)</option>
                <option value="USD">Dólar americano (USD)</option>
                <option value="EUR">Euro (EUR)</option>
              </select>
            </label>
            <label className="field">
              Fuso horário
              <input {...profileForm.register('timezone')} />
            </label>
            <div className="form-actions">
              <Button type="submit" loading={update.isPending}>
                Salvar perfil
              </Button>
            </div>
          </form>
        </Card>
        <Card className="settings-card">
          <div className="settings-card__heading">
            <span>
              <LockKeyhole size={21} />
            </span>
            <div>
              <h2>Alterar senha</h2>
              <p>A alteração encerra todas as sessões abertas.</p>
            </div>
          </div>
          {password.error && <ErrorNotice message={password.error.message} />}
          {password.isSuccess && (
            <div className="success-notice">
              Senha atualizada. Entre novamente nos seus dispositivos.
            </div>
          )}
          <form
            onSubmit={passwordForm.handleSubmit((data) => password.mutate(data))}
            className="settings-form"
          >
            <label className="field">
              Senha atual
              <input
                type="password"
                autoComplete="current-password"
                {...passwordForm.register('currentPassword', { required: true })}
              />
            </label>
            <label className="field">
              Nova senha
              <input
                type="password"
                autoComplete="new-password"
                {...passwordForm.register('newPassword', { required: true, minLength: 10 })}
              />
            </label>
            <div className="form-actions">
              <Button type="submit" loading={password.isPending}>
                Alterar senha
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );

  return (
    <div>
      <PageHeader
        eyebrow="Preferências"
        title="Configurações"
        description="Ajuste aparência, privacidade e comportamento neste dispositivo."
      />
      <div className="settings-grid">
        <Card className="settings-option">
          <span className="settings-option__icon">
            <Palette size={22} />
          </span>
          <div>
            <h2>Aparência</h2>
            <p>Alterne entre o tema claro e escuro.</p>
          </div>
          <button className="toggle-control" onClick={toggleTheme}>
            <span>
              {theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}{' '}
              {theme === 'light' ? 'Claro' : 'Escuro'}
            </span>
            <i className={theme === 'dark' ? 'active' : ''} />
          </button>
        </Card>
        <Card className="settings-option">
          <span className="settings-option__icon">
            <Eye size={22} />
          </span>
          <div>
            <h2>Privacidade visual</h2>
            <p>Oculte valores em locais públicos.</p>
          </div>
          <button className="toggle-control" onClick={toggleHiddenValues}>
            <span>{hiddenValues ? 'Valores ocultos' : 'Valores visíveis'}</span>
            <i className={hiddenValues ? 'active' : ''} />
          </button>
        </Card>
        <Card className="settings-option">
          <span className="settings-option__icon">
            <Wifi size={22} />
          </span>
          <div>
            <h2>Sincronização</h2>
            <p>Alterações exigem conexão e são salvas no servidor.</p>
          </div>
          <span className="status-pill status-pill--paid">Online</span>
        </Card>
        <Card className="settings-option">
          <span className="settings-option__icon">
            <MonitorSmartphone size={22} />
          </span>
          <div>
            <h2>Aplicativo instalável</h2>
            <p>Use o menu do navegador para instalar a Orbe como PWA.</p>
          </div>
          <span className="status-pill">Disponível</span>
        </Card>
      </div>
      <Card className="security-callout">
        <ShieldCheck size={22} />
        <div>
          <strong>Privacidade por padrão</strong>
          <p>
            Preferências visuais ficam neste dispositivo. Dados financeiros permanecem no servidor e
            respostas autenticadas não entram no cache da PWA.
          </p>
        </div>
      </Card>
    </div>
  );
}
