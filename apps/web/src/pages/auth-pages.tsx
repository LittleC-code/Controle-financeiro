import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from '@orbe/shared-validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../app/auth-context';
import { Button, ErrorNotice } from '../components/ui';
import { api } from '../lib/api';

function AuthBrand() {
  return (
    <Link to="/" className="brand brand--large" aria-label="Orbe">
      <span className="brand__mark">
        <span />
      </span>
      <span>orbe</span>
    </Link>
  );
}

function AuthAside() {
  return (
    <aside className="auth-aside">
      <AuthBrand />
      <div className="auth-aside__content">
        <span className="auth-kicker">
          <Sparkles size={14} /> Clareza para suas escolhas
        </span>
        <h1>
          Seu dinheiro,
          <br />
          <em>em órbita.</em>
        </h1>
        <p>Organize contas, acompanhe seu mês e transforme números em decisões mais tranquilas.</p>
        <div className="auth-preview">
          <div className="auth-preview__top">
            <span>Resumo do mês</span>
            <span className="auth-preview__live">
              <i /> Atualizado
            </span>
          </div>
          <strong>R$ 8.420,00</strong>
          <div className="auth-preview__chart">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="auth-preview__metrics">
            <span>
              <small>Receitas</small>R$ 12.480
            </span>
            <span>
              <small>Despesas</small>R$ 4.060
            </span>
          </div>
        </div>
      </div>
      <p className="auth-aside__footer">
        <ShieldCheck size={16} /> Seus dados são privados e protegidos.
      </p>
    </aside>
  );
}

export function LoginPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const mutation = useMutation({
    mutationFn: (data: LoginInput) => api.post('/auth/login', data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(from ?? '/dashboard', { replace: true });
    },
  });

  if (user) return <Navigate to="/dashboard" replace />;
  return (
    <div className="auth-shell">
      <AuthAside />
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <AuthBrand />
        </div>
        <div className="auth-card">
          <span className="eyebrow">Bem-vindo de volta</span>
          <h2>Acesse sua conta</h2>
          <p>Entre para continuar cuidando da sua vida financeira.</p>
          {mutation.error && <ErrorNotice message={mutation.error.message} />}
          <form onSubmit={handleSubmit((data) => mutation.mutate(data))} noValidate>
            <label>
              E-mail
              <div className="input-wrap">
                <Mail size={18} />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  {...register('email')}
                />
              </div>
              {errors.email && <small className="field-error">{errors.email.message}</small>}
            </label>
            <label>
              Senha
              <div className="input-wrap">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <small className="field-error">{errors.password.message}</small>}
            </label>
            <div className="auth-form__helper">
              <label className="check-label">
                <input type="checkbox" /> <span>Lembrar de mim</span>
              </label>
              <Link to="/recuperar-senha">Esqueci minha senha</Link>
            </div>
            <Button type="submit" loading={mutation.isPending} className="auth-submit">
              Entrar <ArrowRight size={18} />
            </Button>
          </form>
          <p className="auth-switch">
            Ainda não tem conta? <Link to="/cadastro">Criar conta grátis</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const password = watch('password') ?? '';
  const mutation = useMutation({
    mutationFn: (data: RegisterInput) => api.post('/auth/register', data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      navigate('/dashboard');
    },
  });
  return (
    <div className="auth-shell">
      <AuthAside />
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <AuthBrand />
        </div>
        <div className="auth-card">
          <span className="eyebrow">Comece hoje</span>
          <h2>Crie sua conta</h2>
          <p>Leva menos de um minuto. Sem cartão de crédito.</p>
          {mutation.error && <ErrorNotice message={mutation.error.message} />}
          <form onSubmit={handleSubmit((data) => mutation.mutate(data))} noValidate>
            <label>
              Nome
              <div className="input-wrap">
                <User size={18} />
                <input
                  autoComplete="name"
                  placeholder="Como podemos chamar você?"
                  {...register('name')}
                />
              </div>
              {errors.name && <small className="field-error">{errors.name.message}</small>}
            </label>
            <label>
              E-mail
              <div className="input-wrap">
                <Mail size={18} />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  {...register('email')}
                />
              </div>
              {errors.email && <small className="field-error">{errors.email.message}</small>}
            </label>
            <label>
              Senha
              <div className="input-wrap">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Crie uma senha forte"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <small className="field-error">{errors.password.message}</small>}
            </label>
            <div className="password-hints">
              <span className={password.length >= 10 ? 'done' : ''}>
                <Check size={13} /> 10 caracteres
              </span>
              <span className={/[A-Z]/.test(password) && /[a-z]/.test(password) ? 'done' : ''}>
                <Check size={13} /> Maiúscula e minúscula
              </span>
              <span className={/\d/.test(password) ? 'done' : ''}>
                <Check size={13} /> Um número
              </span>
            </div>
            <Button type="submit" loading={mutation.isPending} className="auth-submit">
              Criar minha conta <ArrowRight size={18} />
            </Button>
          </form>
          <p className="auth-switch">
            Já tem uma conta? <Link to="/login">Fazer login</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

const recoverSchema = z.object({ email: z.string().email('Informe um e-mail válido.') });

export function RecoverPasswordPage() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string }>({ resolver: zodResolver(recoverSchema) });
  const mutation = useMutation({
    mutationFn: (data: { email: string }) => api.post('/auth/forgot-password', data),
    onSuccess: () => setSent(true),
  });
  return (
    <div className="auth-shell">
      <AuthAside />
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <AuthBrand />
        </div>
        <div className="auth-card auth-card--recover">
          {sent ? (
            <>
              <div className="success-icon">
                <Mail size={28} />
              </div>
              <span className="eyebrow">Confira seu e-mail</span>
              <h2>Instruções enviadas</h2>
              <p>
                Se houver uma conta cadastrada, você receberá um link temporário para criar uma nova
                senha.
              </p>
              <Link to="/login" className="button button--primary auth-submit">
                Voltar ao login
              </Link>
            </>
          ) : (
            <>
              <span className="eyebrow">Recuperar acesso</span>
              <h2>Esqueceu sua senha?</h2>
              <p>Informe seu e-mail e enviaremos as instruções de recuperação.</p>
              {mutation.error && <ErrorNotice message={mutation.error.message} />}
              <form onSubmit={handleSubmit((data) => mutation.mutate(data))}>
                <label>
                  E-mail
                  <div className="input-wrap">
                    <Mail size={18} />
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="voce@exemplo.com"
                      {...register('email')}
                    />
                  </div>
                  {errors.email && <small className="field-error">{errors.email.message}</small>}
                </label>
                <Button type="submit" loading={mutation.isPending} className="auth-submit">
                  Enviar instruções <ArrowRight size={18} />
                </Button>
              </form>
              <p className="auth-switch">
                <Link to="/login">Voltar ao login</Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
