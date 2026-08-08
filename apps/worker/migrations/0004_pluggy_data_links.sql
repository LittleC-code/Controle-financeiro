-- Vínculos entre os recursos importados da Pluggy e o tenant da Orbe.
-- O item/account/transaction ID externo nunca é usado sem o user_id da sessão.
CREATE TABLE pluggy_account_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  pluggy_account_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id,pluggy_account_id),
  UNIQUE(account_id)
);
CREATE INDEX pluggy_account_links_user_idx ON pluggy_account_links(user_id,item_id);

CREATE TABLE pluggy_transaction_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pluggy_transaction_id TEXT NOT NULL,
  pluggy_account_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id,pluggy_transaction_id)
);
CREATE INDEX pluggy_transaction_links_user_idx ON pluggy_transaction_links(user_id,pluggy_account_id);
