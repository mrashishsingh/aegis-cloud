-- Run as aegis_migrator using backend/config/migrate.js.
-- Amounts are simulated INR in paise. Only the owner runs migrations.
CREATE TABLE aegis.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 100),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email <> ''),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE aegis.wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES aegis.users(id),
  balance_paise bigint NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE aegis.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES aegis.wallets(id),
  recipient_id uuid NOT NULL REFERENCES aegis.wallets(id),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sender_id, request_id),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX transactions_recipient ON aegis.transactions(recipient_id, created_at DESC);
CREATE TABLE aegis.ledger_entries (
  transaction_id uuid NOT NULL REFERENCES aegis.transactions(id),
  wallet_id uuid NOT NULL REFERENCES aegis.wallets(id),
  delta_paise bigint NOT NULL CHECK (delta_paise <> 0),
  PRIMARY KEY(transaction_id, wallet_id)
);
CREATE INDEX ledger_wallet ON aegis.ledger_entries(wallet_id);
CREATE TABLE aegis.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES aegis.users(id),
  event_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE aegis.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES aegis.users(id),
  message text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user ON aegis.notifications(user_id, created_at DESC);

-- The trusted backend sets this from verified identity inside a transaction.
-- Missing or reset context must reveal no records.
CREATE FUNCTION aegis.viewer_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path = pg_catalog
AS $$ SELECT nullif(current_setting('aegis.user_id', true), '')::uuid $$;
REVOKE ALL ON FUNCTION aegis.viewer_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis.viewer_id() TO aegis_app;

ALTER TABLE aegis.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE aegis.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE aegis.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE aegis.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE aegis.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE aegis.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_profile ON aegis.users FOR SELECT TO aegis_app USING (id = aegis.viewer_id());
CREATE POLICY own_wallet ON aegis.wallets FOR SELECT TO aegis_app USING (user_id = aegis.viewer_id());
CREATE POLICY own_notifications ON aegis.notifications FOR SELECT TO aegis_app USING (user_id = aegis.viewer_id());
-- The wallet subqueries inherit the wallet policy.
CREATE POLICY own_transfers ON aegis.transactions FOR SELECT TO aegis_app
  USING (EXISTS (SELECT 1 FROM aegis.wallets w WHERE w.id IN (sender_id, recipient_id)));
CREATE POLICY own_entries ON aegis.ledger_entries FOR SELECT TO aegis_app
  USING (wallet_id IN (SELECT id FROM aegis.wallets));

-- No application access to audit logs, password hashes or direct writes.
REVOKE ALL ON aegis.users, aegis.wallets, aegis.transactions, aegis.ledger_entries, aegis.notifications, aegis.audit_logs FROM PUBLIC, aegis_app;
GRANT SELECT (id, full_name, email, created_at) ON aegis.users TO aegis_app;
GRANT SELECT ON aegis.wallets, aegis.transactions, aegis.ledger_entries, aegis.notifications TO aegis_app;
