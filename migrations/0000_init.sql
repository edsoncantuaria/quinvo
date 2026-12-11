CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('cliente', 'prestador')),
  cpf TEXT NOT NULL,
  phone TEXT NOT NULL,
  asaas_customer_id TEXT,
  wallet_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX users_email_unique ON users (email);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  client_id TEXT NOT NULL REFERENCES users (id),
  provider_id TEXT REFERENCES users (id),
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  address TEXT NOT NULL,
  scheduled_at INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('open', 'awaiting_payment', 'confirmed', 'completed', 'expired', 'cancelled')),
  pay_mode TEXT NOT NULL DEFAULT 'full' CHECK (pay_mode IN ('full', 'half', 'card')),
  installments INTEGER NOT NULL DEFAULT 2,
  created_at INTEGER NOT NULL,
  accepted_at INTEGER,
  expires_at INTEGER,
  paid_at INTEGER,
  marked_done_at INTEGER,
  disputed_at INTEGER,
  completed_at INTEGER,
  cancelled_at INTEGER,
  rating_stars INTEGER,
  rating_text TEXT
);
CREATE INDEX orders_client_idx ON orders (client_id);
CREATE INDEX orders_provider_idx ON orders (provider_id);
CREATE INDEX orders_state_idx ON orders (state);

CREATE TABLE declines (
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES users (id),
  PRIMARY KEY (order_id, provider_id)
);

CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users (id),
  text TEXT NOT NULL,
  answer TEXT,
  created_at INTEGER NOT NULL,
  answered_at INTEGER
);
CREATE INDEX questions_order_idx ON questions (order_id);

CREATE TABLE charges (
  id TEXT PRIMARY KEY NOT NULL,
  order_id INTEGER NOT NULL REFERENCES orders (id),
  kind TEXT NOT NULL CHECK (kind IN ('full', 'first_half', 'second_half', 'card')),
  amount_cents INTEGER NOT NULL,
  provider_cents INTEGER NOT NULL,
  fee_cents INTEGER NOT NULL,
  installments INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'expired', 'cancelled')),
  external_id TEXT NOT NULL,
  pix_payload TEXT,
  qr_image TEXT,
  invoice_url TEXT,
  due_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX charges_order_idx ON charges (order_id);
CREATE UNIQUE INDEX charges_external_unique ON charges (external_id);
CREATE UNIQUE INDEX charges_one_pending_per_order ON charges (order_id) WHERE status = 'pending';

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  order_id INTEGER REFERENCES orders (id),
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  code TEXT NOT NULL
);
CREATE INDEX events_order_idx ON events (order_id);

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id),
  order_id INTEGER NOT NULL REFERENCES orders (id),
  kind TEXT NOT NULL CHECK (kind IN ('reserve', 'release')),
  amount_cents INTEGER NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX ledger_user_idx ON ledger (user_id);
