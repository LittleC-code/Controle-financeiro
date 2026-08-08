-- Associar eventos e itens Pluggy ao tenant (user_id).
-- O clientUserId enviado no Connect Token é o UUID do usuário autenticado.
ALTER TABLE pluggy_webhook_events ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE pluggy_items ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX pluggy_webhook_events_user_idx ON pluggy_webhook_events(user_id,received_at);
CREATE INDEX pluggy_items_user_idx ON pluggy_items(user_id,updated_at);
