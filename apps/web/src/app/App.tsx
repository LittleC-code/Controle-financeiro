import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth-context';
import { AppLayout } from '../layouts/app-layout';
import { LoginPage, RegisterPage, RecoverPasswordPage } from '../pages/auth-pages';
import { DashboardPage } from '../pages/dashboard-page';
import { TransactionsPage, TransactionFormPage } from '../pages/transactions-page';
import { AccountsPage } from '../pages/accounts-page';
import { CategoriesPage } from '../pages/categories-page';
import { BudgetsPage } from '../pages/budgets-page';
import { ReportsPage } from '../pages/reports-page';
import { RecurringPage } from '../pages/recurring-page';
import { TransferPage } from '../pages/transfer-page';
import { DataPage } from '../pages/data-page';
import { SettingsPage } from '../pages/settings-page';
import { Skeleton } from '../components/ui';

function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="boot-screen">
        <div className="brand brand--large">
          <span className="brand__mark">
            <span />
          </span>
          <span>orbe</span>
        </div>
        <Skeleton className="boot-screen__line" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <AppLayout />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<RegisterPage />} />
      <Route path="/recuperar-senha" element={<RecoverPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/transacoes" element={<TransactionsPage />} />
        <Route path="/transacoes/nova" element={<TransactionFormPage />} />
        <Route path="/transacoes/:id" element={<TransactionFormPage />} />
        <Route path="/contas" element={<AccountsPage />} />
        <Route path="/categorias" element={<CategoriesPage />} />
        <Route path="/transferencias" element={<TransferPage />} />
        <Route path="/parcelamentos" element={<TransactionsPage installmentsOnly />} />
        <Route path="/recorrencias" element={<RecurringPage />} />
        <Route path="/orcamentos" element={<BudgetsPage />} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/importar" element={<DataPage mode="import" />} />
        <Route path="/exportar" element={<DataPage mode="export" />} />
        <Route path="/backups" element={<DataPage mode="backup" />} />
        <Route path="/configuracoes" element={<SettingsPage mode="settings" />} />
        <Route path="/perfil" element={<SettingsPage mode="profile" />} />
        <Route path="/lixeira" element={<TransactionsPage trashOnly />} />
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
