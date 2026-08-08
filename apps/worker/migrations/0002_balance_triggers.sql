CREATE TRIGGER IF NOT EXISTS transactions_balance_insert AFTER INSERT ON transactions
WHEN NEW.status='PAID' AND NEW.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+
    CASE NEW.transaction_type WHEN 'INCOME' THEN NEW.amount_cents ELSE -NEW.amount_cents END,
    updated_at=NEW.updated_at WHERE id=NEW.account_id;
END;

CREATE TRIGGER IF NOT EXISTS transactions_balance_update AFTER UPDATE ON transactions BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-
    CASE OLD.transaction_type WHEN 'INCOME' THEN OLD.amount_cents ELSE -OLD.amount_cents END,
    updated_at=NEW.updated_at WHERE id=OLD.account_id AND OLD.status='PAID' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents+
    CASE NEW.transaction_type WHEN 'INCOME' THEN NEW.amount_cents ELSE -NEW.amount_cents END,
    updated_at=NEW.updated_at WHERE id=NEW.account_id AND NEW.status='PAID' AND NEW.deleted_at IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS transactions_balance_delete AFTER DELETE ON transactions
WHEN OLD.status='PAID' AND OLD.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-
    CASE OLD.transaction_type WHEN 'INCOME' THEN OLD.amount_cents ELSE -OLD.amount_cents END
    WHERE id=OLD.account_id;
END;

CREATE TRIGGER IF NOT EXISTS transfers_balance_insert AFTER INSERT ON transfers
WHEN NEW.status='COMPLETED' AND NEW.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents-NEW.amount_cents,updated_at=NEW.updated_at WHERE id=NEW.source_account_id;
  UPDATE accounts SET current_balance_cents=current_balance_cents+NEW.amount_cents,updated_at=NEW.updated_at WHERE id=NEW.destination_account_id;
END;

CREATE TRIGGER IF NOT EXISTS transfers_balance_update AFTER UPDATE ON transfers BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+OLD.amount_cents,updated_at=NEW.updated_at
    WHERE id=OLD.source_account_id AND OLD.status='COMPLETED' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents-OLD.amount_cents,updated_at=NEW.updated_at
    WHERE id=OLD.destination_account_id AND OLD.status='COMPLETED' AND OLD.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents-NEW.amount_cents,updated_at=NEW.updated_at
    WHERE id=NEW.source_account_id AND NEW.status='COMPLETED' AND NEW.deleted_at IS NULL;
  UPDATE accounts SET current_balance_cents=current_balance_cents+NEW.amount_cents,updated_at=NEW.updated_at
    WHERE id=NEW.destination_account_id AND NEW.status='COMPLETED' AND NEW.deleted_at IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS transfers_balance_delete AFTER DELETE ON transfers
WHEN OLD.status='COMPLETED' AND OLD.deleted_at IS NULL BEGIN
  UPDATE accounts SET current_balance_cents=current_balance_cents+OLD.amount_cents WHERE id=OLD.source_account_id;
  UPDATE accounts SET current_balance_cents=current_balance_cents-OLD.amount_cents WHERE id=OLD.destination_account_id;
END;
