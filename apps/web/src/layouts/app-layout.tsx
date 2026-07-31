import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  ChevronDown,
  CircleDollarSign,
  CreditCard,
  Eye,
  EyeOff,
  FileDown,
  Gauge,
  Landmark,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  Repeat2,
  Settings,
  ShieldCheck,
  Sun,
  Tags,
  Trash2,
  Upload,
  WalletCards,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/auth-context';
import { usePreferences } from '../app/preferences-context';
import { monthLabel } from '../lib/format';

const mainNav = [
  { to: '/dashboard', label: 'Visão geral', icon: LayoutGrid },
  { to: '/transacoes', label: 'Transações', icon: ArrowLeftRight },
  { to: '/contas', label: 'Contas', icon: Landmark },
  { to: '/categorias', label: 'Categorias', icon: Tags },
  { to: '/parcelamentos', label: 'Parcelamentos', icon: CreditCard },
  { to: '/recorrencias', label: 'Recorrências', icon: Repeat2 },
  { to: '/orcamentos', label: 'Orçamentos', icon: Gauge },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
];

const utilityNav = [
  { to: '/importar', label: 'Importar', icon: Upload },
  { to: '/exportar', label: 'Exportar', icon: FileDown },
  { to: '/backups', label: 'Backups', icon: ShieldCheck },
  { to: '/lixeira', label: 'Lixeira', icon: Trash2 },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { hiddenValues, toggleHiddenValues, theme, toggleTheme } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}
        aria-label="Navegação principal"
      >
        <div className="brand-row">
          <Link to="/dashboard" className="brand" aria-label="Orbe — início">
            <span className="brand__mark">
              <span />
            </span>
            <span>orbe</span>
          </Link>
          <button
            className="icon-button sidebar__close"
            onClick={() => setMenuOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
        </div>
        <nav className="sidebar__nav">
          <span className="nav-label">Organizar</span>
          {mainNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
          <span className="nav-label nav-label--spaced">Gerenciar</span>
          {utilityNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__help">
          <div>
            <CircleDollarSign size={21} />
          </div>
          <strong>Seu mês, mais leve</strong>
          <p>Revise os lançamentos pendentes antes de fechar o período.</p>
        </div>
        <div className="sidebar__profile">
          <span className="avatar">{user?.name.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong>{user?.name}</strong>
            <span>Conta pessoal</span>
          </div>
          <button
            className="icon-button"
            onClick={() => setProfileOpen(!profileOpen)}
            aria-label="Abrir menu do perfil"
          >
            <ChevronDown size={18} />
          </button>
        </div>
      </aside>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Fechar menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu size={22} />
          </button>
          <div className="topbar__period">
            <span>Período</span>
            <button>
              {monthLabel()} <ChevronDown size={15} />
            </button>
          </div>
          <div className="topbar__actions">
            <span
              className={`connection ${online ? 'connection--online' : ''}`}
              title={online ? 'Conectado' : 'Sem conexão'}
            >
              <i /> <span>{online ? 'Sincronizado' : 'Offline'}</span>
            </span>
            <button
              className="icon-button"
              onClick={toggleHiddenValues}
              aria-label={hiddenValues ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {hiddenValues ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Usar tema escuro' : 'Usar tema claro'}
            >
              {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
            </button>
            <button className="icon-button notification-button" aria-label="Notificações">
              <Bell size={19} />
              <span />
            </button>
            <Link to="/transacoes/nova" className="button button--primary topbar__add">
              <Plus size={18} /> <span>Novo lançamento</span>
            </Link>
          </div>
          {profileOpen && (
            <div className="profile-popover">
              <Link to="/perfil">Meu perfil</Link>
              <button onClick={handleLogout}>Sair da conta</button>
            </div>
          )}
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Navegação mobile">
        <NavLink to="/dashboard">
          <LayoutGrid size={21} />
          <span>Início</span>
        </NavLink>
        <NavLink to="/transacoes">
          <WalletCards size={21} />
          <span>Lançamentos</span>
        </NavLink>
        <Link to="/transacoes/nova" className="mobile-nav__add" aria-label="Adicionar lançamento">
          <Plus size={25} />
        </Link>
        <NavLink to="/relatorios">
          <BarChart3 size={21} />
          <span>Relatórios</span>
        </NavLink>
        <button onClick={() => setMenuOpen(true)}>
          <Menu size={21} />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
