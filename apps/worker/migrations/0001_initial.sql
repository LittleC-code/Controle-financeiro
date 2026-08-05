PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BRL' CHECK(currency IN ('BRL','USD','EUR')),
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_expires_at_idx ON sessions(expires_at);
CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX password_reset_tokens_user_id_idx ON password_reset_tokens(user_id);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 100),
  type TEXT NOT NULL CHECK(type IN ('CHECKING','SAVINGS','CASH','CREDIT_CARD','INVESTMENT')),
  initial_balance_cents INTEGER NOT NULL DEFAULT 0, current_balance_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BRL', color TEXT, icon TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX accounts_user_deleted_idx ON accounts(user_id,deleted_at);
CREATE TABLE categories (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 100),
  type TEXT NOT NULL CHECK(type IN ('INCOME','EXPENSE')),
  parent_category_id TEXT REFERENCES categories(id), color TEXT, icon TEXT,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  UNIQUE(user_id,name,type)
);
CREATE INDEX categories_user_deleted_idx ON categories(user_id,deleted_at);

CREATE TABLE recurring_transactions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id), category_id TEXT REFERENCES categories(id),
  description TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  transaction_type TEXT NOT NULL CHECK(transaction_type IN ('INCOME','EXPENSE')),
  frequency TEXT NOT NULL CHECK(frequency IN ('DAILY','WEEKLY','MONTHLY','YEARLY')),
  interval INTEGER NOT NULL DEFAULT 1 CHECK(interval BETWEEN 1 AND 365),
  start_date TEXT NOT NULL, end_date TEXT, next_generation_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX recurring_due_idx ON recurring_transactions(user_id,is_active,next_generation_date);
CREATE TABLE transactions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id), category_id TEXT REFERENCES categories(id),
  description TEXT NOT NULL CHECK(length(description) BETWEEN 2 AND 160),
  amount_cents INTEGER NOT NULL CHECK(amount_cents BETWEEN 1 AND 9000000000000),
  transaction_type TEXT NOT NULL CHECK(transaction_type IN ('INCOME','EXPENSE')),
  transaction_date TEXT NOT NULL, due_date TEXT, payment_date TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PAID','CANCELED')),
  payment_method TEXT, notes TEXT,
  recurring_transaction_id TEXT REFERENCES recurring_transactions(id), installment_group_id TEXT,
  installment_number INTEGER, installment_total INTEGER, version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  UNIQUE(recurring_transaction_id,transaction_date)
);
CREATE INDEX transactions_user_date_idx ON transactions(user_id,transaction_date);
CREATE INDEX transactions_user_status_due_idx ON transactions(user_id,status,due_date);
CREATE INDEX transactions_installment_idx ON transactions(installment_group_id);
CREATE TABLE transfers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_account_id TEXT NOT NULL REFERENCES accounts(id), destination_account_id TEXT NOT NULL REFERENCES accounts(id),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0), transaction_date TEXT NOT NULL,
  description TEXT, status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('PENDING','COMPLETED','CANCELED')),
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  CHECK(source_account_id <> destination_account_id)
);
CREATE INDEX transfers_user_date_idx ON transfers(user_id,transaction_date);
CREATE TABLE budgets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id), reference_month INTEGER NOT NULL CHECK(reference_month BETWEEN 1 AND 12),
  reference_year INTEGER NOT NULL CHECK(reference_year BETWEEN 2000 AND 2200),
  limit_amount_cents INTEGER NOT NULL CHECK(limit_amount_cents > 0),
  alert_percentage INTEGER NOT NULL DEFAULT 80 CHECK(alert_percentage BETWEEN 1 AND 100),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(user_id,category_id,reference_month,reference_year)
);
CREATE INDEX budgets_user_period_idx ON budgets(user_id,reference_year,reference_month);
CREATE TABLE backups (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL, database_version TEXT NOT NULL,
  application_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','COMPLETED','FAILED','RESTORED')),
  created_at TEXT NOT NULL
);
CREATE INDEX backups_user_created_idx ON backups(user_id,created_at);
CREATE TABLE idempotency_keys (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT NOT NULL,
  request_hash TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(user_id,key)
);
CREATE INDEX idempotency_created_idx ON idempotency_keys(created_at);
CREATE TABLE pluggy_webhook_events (
  event_id TEXT PRIMARY KEY, event_name TEXT NOT NULL, item_id TEXT NOT NULL, payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK(status IN ('QUEUED','PROCESSED','FAILED')),
  received_at TEXT NOT NULL, processed_at TEXT, error_message TEXT
);
CREATE TABLE pluggy_items (
  item_id TEXT PRIMARY KEY, status TEXT NOT NULL, connector_id TEXT, last_event_id TEXT NOT NULL,
  raw_data TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TRIGGER transactions_balance_insert AFTER INSERT ON transactions
WHEN NEW.status='PAID' AND NEW.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+
    CASE NEW.transaction_type WHEN 'INCOME' THEN NEW.amount_cents ELSE -NEW.amount_cents END,
    updated_at=NEW.updated_at WHERE id=NEW.account_id;
END;
CREATE TRIGGER transactions_balance_update AFTER UPDATE ON transactions BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-
    CASE OLD.transaction_type WHEN 'INCOME' THEN OLD.amount_cents ELSE -OLD.amount_cents END,
    updated_at=NEW.updated_at WHERE id=OLD.account_id AND OLD.status='PAID' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents+
    CASE NEW.transaction_type WHEN 'INCOME' THEN NEW.amount_cents ELSE -NEW.amount_cents END,
    updated_at=NEW.updated_at WHERE id=NEW.account_id AND NEW.status='PAID' AND NEW.deleted_at IS NULL;
END;
CREATE TRIGGER transactions_balance_delete AFTER DELETE ON transactions
WHEN OLD.status='PAID' AND OLD.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-
    CASE OLD.transaction_type WHEN 'INCOME' THEN OLD.amount_cents ELSE -OLD.amount_cents END
    WHERE id=OLD.account_id;
END;
CREATE TRIGGER transfers_balance_insert AFTER INSERT ON transfers
WHEN NEW.status='COMPLETED' AND NEW.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-NEW.amount_cents,updated_at=NEW.updated_at WHERE id=NEW.source_account_id;
  UPDATE accounts SET current_balance_cents=current_balance_cents+NEW.amount_cents,updated_at=NEW.updated_at WHERE id=NEW.destination_account_id;
END;
CREATE TRIGGER transfers_balance_update AFTER UPDATE ON transfers BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+OLD.amount_cents,updated_at=NEW.updated_at
    WHERE id=OLD.source_account_id AND OLD.status='COMPLETED' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents-OLD.amount_cents,updated_at=NEW.updated_at
    WHERE id=OLD.destination_account_id AND OLD.status='COMPLETED' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents-NEW.amount_cents,updated_at=NEW.updated_at
    WHERE id=NEW.source_account_id AND NEW.status='COMPLETED' AND NEW.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents+NEW.amount_cents,updated_at=NEW.updated_at
    WHERE id=NEW.destination_account_id AND NEW.status='COMPLETED' AND NEW.deleted_at IS NULL;
END;
CREATE TRIGGER transfers_balance_delete AFTER DELETE ON transfers
WHEN OLD.status='COMPLETED' AND OLD.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+OLD.amount_cents WHERE id=OLD.source_account_id;
  UPDATE accounts SET current_balance_cents=current_balance_cents-OLD.amount_cents WHERE id=OLD.destination_account_id;
END;
