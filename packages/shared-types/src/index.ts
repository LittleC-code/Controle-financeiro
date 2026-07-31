export type TransactionType = 'INCOME' | 'EXPENSE';
export type TransactionStatus = 'PENDING' | 'PAID' | 'CANCELED';
export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT_CARD' | 'INVESTMENT';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  currency: string;
  timezone: string;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalanceCents: number;
  currentBalanceCents: number;
  currency: string;
  color: string | null;
  icon: string | null;
  isActive: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  color: string | null;
  icon: string | null;
  parentCategoryId: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amountCents: number;
  transactionType: TransactionType;
  transactionDate: string;
  dueDate: string | null;
  paymentDate: string | null;
  status: TransactionStatus;
  paymentMethod: string | null;
  notes: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  account?: Pick<Account, 'id' | 'name' | 'color'>;
  category?: Pick<Category, 'id' | 'name' | 'color'> | null;
}

export interface DashboardSummary {
  balanceCents: number;
  incomeCents: number;
  expenseCents: number;
  pendingIncomeCents: number;
  pendingExpenseCents: number;
  savingsRate: number;
  recentTransactions: Transaction[];
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
  requestId?: string;
}

export interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
