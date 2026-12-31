import { sql } from "drizzle-orm";
import { db } from ".";

// Ensure new columns exist on databases created before this change (idempotent)
export async function ensureSchema() {
  try {
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS category_id integer REFERENCES categories(id)`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS currency varchar(3) NOT NULL DEFAULT 'INR'`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_header_color varchar(7) NOT NULL DEFAULT '#ff4500'`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_accent_color varchar(7) NOT NULL DEFAULT '#ff4500'`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_text_color varchar(7) NOT NULL DEFAULT '#111827'`);
    await db.execute(sql`ALTER TABLE bill_items ALTER COLUMN quantity DROP NOT NULL`);
    await db.execute(sql`ALTER TABLE bill_items ADD COLUMN IF NOT EXISTS discount integer DEFAULT 0`);
    await db.execute(sql`ALTER TABLE bills ADD COLUMN IF NOT EXISTS phone varchar(20)`);
    await db.execute(sql`ALTER TABLE bills ADD COLUMN IF NOT EXISTS email varchar(254)`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS app_icon_path varchar(255)`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS favicon_path varchar(255)`);
    await db.execute(sql`DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='app_settings' AND column_name='business_type') AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='app_settings' AND column_name='sales_mode') THEN ALTER TABLE app_settings RENAME COLUMN business_type TO sales_mode; END IF; END $$;`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS sales_mode varchar(50) NOT NULL DEFAULT 'retail'`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS signup_enabled boolean NOT NULL DEFAULT false`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS auto_update_enabled boolean NOT NULL DEFAULT true`);
    await db.execute(sql`UPDATE app_settings SET auto_update_enabled = true WHERE auto_update_enabled IS NULL`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS rate_limit_enabled boolean NOT NULL DEFAULT true`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS rate_limit_window_seconds integer NOT NULL DEFAULT 900`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS rate_limit_max integer NOT NULL DEFAULT 300`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS auth_rate_limit_max integer NOT NULL DEFAULT 5`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS auth_lockout_seconds integer NOT NULL DEFAULT 86400`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS printer_width_mm integer NOT NULL DEFAULT 58`);
    await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS smtp_config jsonb`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS email_template jsonb`);
    await db.execute(sql`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS email_templates jsonb`);
    await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS otp jsonb`);
    await db.execute(sql`ALTER TABLE categories DROP COLUMN IF EXISTS description`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS cart (id integer PRIMARY KEY, items jsonb NOT NULL DEFAULT '[]'::jsonb, updated_at timestamp DEFAULT now())`);
    await db.execute(sql`INSERT INTO cart (id, items) VALUES (1, '[]'::jsonb) ON CONFLICT (id) DO NOTHING`);
  } catch (e) {
    console.error("Schema ensure failed:", e);
  }
}
