const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: /sslmode=require/.test(connectionString) ? { rejectUnauthorized: false } : undefined,
  max: 10
});

const query = (text, params) => pool.query(text, params);

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS stores (
      id BIGINT PRIMARY KEY,
      name TEXT,
      domain TEXT,
      access_token TEXT,
      scope TEXT,
      config JSONB NOT NULL DEFAULT '{}'::jsonb,
      installed_at TIMESTAMPTZ DEFAULT now(),
      uninstalled_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      name TEXT,
      phone TEXT,
      prize TEXT,
      code TEXT,
      page TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (store_id, email)
    );

    CREATE TABLE IF NOT EXISTS events (
      id BIGSERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      visitor TEXT,
      meta JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS events_store_time ON events (store_id, created_at);

    CREATE TABLE IF NOT EXISTS restock_requests (
      id SERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      product_id BIGINT NOT NULL,
      variant_id BIGINT NOT NULL,
      product_name TEXT,
      variant_label TEXT,
      url TEXT,
      email TEXT,
      phone TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      notified_at TIMESTAMPTZ,
      result TEXT
    );
    CREATE INDEX IF NOT EXISTS restock_pending ON restock_requests (store_id, product_id) WHERE notified_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS restock_unique_email ON restock_requests (store_id, variant_id, email) WHERE notified_at IS NULL AND email IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS restock_unique_phone ON restock_requests (store_id, variant_id, phone) WHERE notified_at IS NULL AND phone IS NOT NULL;

    CREATE TABLE IF NOT EXISTS abandoned_carts (
      id BIGINT NOT NULL,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      email TEXT,
      phone TEXT,
      name TEXT,
      total NUMERIC,
      currency TEXT,
      url TEXT,
      products JSONB,
      tn_created_at TIMESTAMPTZ,
      status TEXT NOT NULL DEFAULT 'pending',
      sent_at TIMESTAMPTZ,
      error TEXT,
      recovered_order_id BIGINT,
      recovered_total NUMERIC,
      recovered_at TIMESTAMPTZ,
      PRIMARY KEY (store_id, id)
    );
    CREATE INDEX IF NOT EXISTS carts_status ON abandoned_carts (store_id, status);

    ALTER TABLE stores ADD COLUMN IF NOT EXISTS detected_style JSONB;
    ALTER TABLE stores ADD COLUMN IF NOT EXISTS bundle_promotion_id TEXT;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS sent_via TEXT;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS prev_status TEXT;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS reminders INT NOT NULL DEFAULT 0;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS coupon_code TEXT;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS coupon_pct NUMERIC;
    ALTER TABLE abandoned_carts ADD COLUMN IF NOT EXISTS coupon_expires TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS pending_orders (
      id BIGINT NOT NULL,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      number TEXT,
      token TEXT,
      email TEXT,
      phone TEXT,
      name TEXT,
      total NUMERIC,
      products JSONB,
      gateway TEXT,
      tn_created_at TIMESTAMPTZ,
      status TEXT NOT NULL DEFAULT 'pending',
      sent_at TIMESTAMPTZ,
      sent_via TEXT,
      reminders INT NOT NULL DEFAULT 0,
      error TEXT,
      paid_at TIMESTAMPTZ,
      PRIMARY KEY (store_id, id)
    );
    CREATE INDEX IF NOT EXISTS pending_orders_status ON pending_orders (store_id, status);
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS variant TEXT;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS mode TEXT;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS prize_index INT;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS prize_none BOOLEAN DEFAULT false;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS coupon_id BIGINT;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    ALTER TABLE leads ADD COLUMN IF NOT EXISTS coupon_error TEXT;

    CREATE TABLE IF NOT EXISTS photo_history (
      id BIGSERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      product_id BIGINT NOT NULL,
      kind TEXT NOT NULL,
      src TEXT NOT NULL,
      sm TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS photo_history_product ON photo_history (store_id, product_id, id DESC);

    CREATE TABLE IF NOT EXISTS messages (
      id BIGSERIAL PRIMARY KEY,
      store_id BIGINT REFERENCES stores(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      recipient TEXT,
      kind TEXT,
      status TEXT,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

module.exports = { pool, query, migrate };
