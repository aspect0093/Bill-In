#!/usr/bin/env npx tsx
import "dotenv/config";
import readline from "node:readline";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

const DATABASE_URL: string = process.env.DATABASE_URL ?? "";
if (!DATABASE_URL) {
  console.error("DATABASE_URL is required. Add it to your .env file.");
  process.exit(1);
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+91\s?\d{10}$/;
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const LIMITS = { userName: 100, userEmail: 254, userPhone: 20, password: 72, roleName: 50 };

const DEFAULT_ROLES = [
  {
    name: "owner",
    color: "#ff4500",
    textColor: "#ffffff",
    permissions: ["manage_users", "manage_roles", "manage_products", "manage_categories", "manage_customers", "manage_bills", "manage_sales", "manage_design", "manage_integrations", "manage_dashboard", "manage_settings"],
  },
  {
    name: "employee",
    color: "#b388ff",
    textColor: "#ffffff",
    permissions: ["manage_users", "manage_products", "manage_categories", "manage_customers", "manage_bills", "manage_sales", "manage_dashboard"],
  },
  {
    name: "staff",
    color: "#4cc9f0",
    textColor: "#0b1220",
    permissions: ["manage_products", "manage_categories", "manage_customers", "manage_bills", "manage_sales"],
  },
  {
    name: "customer",
    color: "#ffd166",
    textColor: "#1a1a1a",
    permissions: [],
  },
];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS roles (
  id serial PRIMARY KEY,
  name varchar(50) NOT NULL UNIQUE,
  color varchar(7) NOT NULL DEFAULT '#ff4500',
  text_color varchar(7) NOT NULL DEFAULT '#ffffff',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp DEFAULT now()
);
ALTER TABLE roles ADD COLUMN IF NOT EXISTS color varchar(7) NOT NULL DEFAULT '#ff4500';
ALTER TABLE roles ADD COLUMN IF NOT EXISTS text_color varchar(7) NOT NULL DEFAULT '#ffffff';
ALTER TABLE roles ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  phone varchar(20) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  role_id integer,
  created_at timestamp DEFAULT now()
);
CREATE TABLE IF NOT EXISTS customers (
  id serial PRIMARY KEY,
  name varchar(100) NOT NULL,
  phone varchar(20),
  email varchar(254),
  created_at timestamp DEFAULT now()
);
CREATE TABLE IF NOT EXISTS categories (
  id serial PRIMARY KEY,
  name varchar(60) NOT NULL UNIQUE,
  created_at timestamp DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  name varchar(120) NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  price numeric(10, 2) NOT NULL,
  image_path varchar(255),
  category_id integer REFERENCES categories(id),
  sku varchar(50),
  stock integer DEFAULT 0,
  created_at timestamp DEFAULT now()
);
ALTER TABLE products ADD COLUMN IF NOT EXISTS description varchar(1000) NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_path varchar(255);
ALTER TABLE products ADD COLUMN IF NOT EXISTS category_id integer REFERENCES categories(id);
CREATE TABLE IF NOT EXISTS bills (
  id serial PRIMARY KEY,
  number varchar(50) NOT NULL UNIQUE,
  customer_id integer,
  total numeric(10, 2) NOT NULL,
  status varchar(30) DEFAULT 'pending',
  created_at timestamp DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bill_items (
  id serial PRIMARY KEY,
  bill_id integer,
  product_id integer,
  item_name varchar(120),
  quantity integer,
  discount integer DEFAULT 0,
  price numeric(10, 2) NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (
  id serial PRIMARY KEY,
  app_name varchar(100) DEFAULT 'Bill-In',
  theme_name varchar(50) NOT NULL DEFAULT 'Racing Black',
  primary_color varchar(7) NOT NULL DEFAULT '#ff4500',
  primary_foreground_color varchar(7) NOT NULL DEFAULT '#ffffff',
  background_color varchar(7) NOT NULL DEFAULT '#1a1a1a',
  foreground_color varchar(7) NOT NULL DEFAULT '#f5f5f5',
  card_color varchar(7) NOT NULL DEFAULT '#242424',
  muted_color varchar(7) NOT NULL DEFAULT '#2a2a2a',
  muted_foreground_color varchar(7) NOT NULL DEFAULT '#a3a3a3',
  border_color varchar(7) NOT NULL DEFAULT '#333333',
  currency varchar(3) NOT NULL DEFAULT 'USD',
  currency_symbol varchar(8) NOT NULL DEFAULT '$',
  country_code varchar(8) NOT NULL DEFAULT '+91',
  invoice_header_color varchar(7) NOT NULL DEFAULT '#ff4500',
  invoice_accent_color varchar(7) NOT NULL DEFAULT '#ff4500',
  invoice_text_color varchar(7) NOT NULL DEFAULT '#111827'
);
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS theme_name varchar(50) NOT NULL DEFAULT 'Racing Black';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS primary_color varchar(7) NOT NULL DEFAULT '#ff4500';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS primary_foreground_color varchar(7) NOT NULL DEFAULT '#ffffff';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS background_color varchar(7) NOT NULL DEFAULT '#1a1a1a';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS foreground_color varchar(7) NOT NULL DEFAULT '#f5f5f5';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS card_color varchar(7) NOT NULL DEFAULT '#242424';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS muted_color varchar(7) NOT NULL DEFAULT '#2a2a2a';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS muted_foreground_color varchar(7) NOT NULL DEFAULT '#a3a3a3';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS border_color varchar(7) NOT NULL DEFAULT '#333333';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS currency varchar(3) NOT NULL DEFAULT 'USD';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS currency_symbol varchar(8) NOT NULL DEFAULT '$';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS country_code varchar(8) NOT NULL DEFAULT '+91';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_header_color varchar(7) NOT NULL DEFAULT '#ff4500';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_accent_color varchar(7) NOT NULL DEFAULT '#ff4500';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS invoice_text_color varchar(7) NOT NULL DEFAULT '#111827';

-- Enforce text limits on databases created before these limits existed
ALTER TABLE roles ALTER COLUMN name TYPE varchar(50);
ALTER TABLE roles ALTER COLUMN color TYPE varchar(7);
ALTER TABLE roles ALTER COLUMN text_color TYPE varchar(7);
ALTER TABLE users ALTER COLUMN name TYPE varchar(100);
ALTER TABLE users ALTER COLUMN email TYPE varchar(254);
ALTER TABLE users ALTER COLUMN phone TYPE varchar(20);
ALTER TABLE users ALTER COLUMN password_hash TYPE varchar(255);
ALTER TABLE customers ALTER COLUMN name TYPE varchar(100);
ALTER TABLE customers ALTER COLUMN phone TYPE varchar(20);
ALTER TABLE customers ALTER COLUMN email TYPE varchar(254);
ALTER TABLE categories ALTER COLUMN name TYPE varchar(60);
ALTER TABLE products ALTER COLUMN name TYPE varchar(120);
ALTER TABLE products ALTER COLUMN description TYPE varchar(1000);
ALTER TABLE products ALTER COLUMN image_path TYPE varchar(255);
ALTER TABLE products ALTER COLUMN sku TYPE varchar(50);
ALTER TABLE bills ALTER COLUMN number TYPE varchar(50);
ALTER TABLE bills ALTER COLUMN status TYPE varchar(30);
ALTER TABLE app_settings ALTER COLUMN app_name TYPE varchar(100);
`;

function createPrompter() {
  if (!process.stdin.isTTY) {
    const lines = fs.readFileSync(0, "utf8").split(/\r?\n/);
    let index = 0;
    const nextLine = () => {
      if (index >= lines.length) throw new Error("No input provided for setup prompt.");
      return lines[index++];
    };
    return {
      async ask(question: string) {
        process.stdout.write(question);
        return nextLine().trim();
      },
      async askHidden(question: string) {
        process.stdout.write(question + "\n");
        return nextLine();
      },
      close() {},
    };
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const rlAny = rl as any;
  return {
    ask(question: string) {
      return new Promise<string>((resolve) => rl.question(question, (answer) => resolve(answer.trim())));
    },
    askHidden(question: string) {
      return new Promise<string>((resolve) => {
        const original = rlAny._writeToOutput;
        rlAny.output.write(question);
        rlAny._writeToOutput = () => {};
        rl.question("", (answer: string) => {
          rlAny._writeToOutput = original;
          rlAny.output.write("\n");
          resolve(answer);
        });
      });
    },
    close() {
      rl.close();
    },
  };
}

async function main() {
  console.log("\nBill-In setup");
  console.log(`Database: ${DATABASE_URL.replace(/:\/\/([^:]+):([^@]+)@/, "://$1:***@")}\n`);

  const pool = new Pool({ connectionString: DATABASE_URL });
  const prompter = createPrompter();

  try {
    console.log("Creating database tables...");
    await pool.query(SCHEMA_SQL);
    console.log("Schema ready.");

    console.log("\nSetting up default roles...");
    for (const role of DEFAULT_ROLES) {
      const res = await pool.query(
        "INSERT INTO roles (name, color, text_color, permissions) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (name) DO NOTHING RETURNING id",
        [role.name, role.color, role.textColor, JSON.stringify(role.permissions)]
      );
      console.log(`  ${res.rowCount ? "Created" : "Exists "} role: ${role.name} (${role.permissions.length} permission${role.permissions.length === 1 ? "" : "s"})`);
    }

    const migrateOnly = process.argv.includes("--migrate");
  const ownerRoleResult = await pool.query("SELECT id FROM roles WHERE name = 'owner' LIMIT 1");
    const ownerRoleId = ownerRoleResult.rows[0]?.id;
    const existingOwners = await pool.query(
      "SELECT name, email FROM users WHERE role_id = $1 ORDER BY id",
      [ownerRoleId]
    );

    let createOwner = !migrateOnly;
    if (!migrateOnly && existingOwners.rowCount && existingOwners.rowCount > 0) {
      console.log("\nExisting owner account(s):");
      for (const owner of existingOwners.rows) console.log(`  - ${owner.name} <${owner.email}>`);
      const answer = (await prompter.ask("\nCreate another owner account? (y/N): ")).toLowerCase();
      createOwner = answer === "y" || answer === "yes";
    }

    if (createOwner && !migrateOnly) {
      console.log("\nCreate the owner account");
      const defaultName = "Owner";
      let name = "";
      while (!name) {
        const nameInput = await prompter.ask(`Owner name [${defaultName}]: `);
        const candidate = nameInput || defaultName;
        if (candidate.length > LIMITS.userName) {
          console.log(`Name must be ${LIMITS.userName} characters or fewer.`);
          continue;
        }
        name = candidate;
      }

      let email = "";
      while (!EMAIL_RE.test(email) || email.length > LIMITS.userEmail) {
        email = (await prompter.ask("Owner email: ")).trim().toLowerCase();
        if (email.length > LIMITS.userEmail) console.log(`Email must be ${LIMITS.userEmail} characters or fewer.`);
        else if (!EMAIL_RE.test(email)) console.log("Please enter a valid email address.");
      }

      let phone = "";
      while (!PHONE_RE.test(phone)) {
        phone = await prompter.ask("Owner phone (+91 9876543210): ");
        if (!PHONE_RE.test(phone)) console.log("Please enter a valid Indian phone number (+91XXXXXXXXXX).");
      }

      const duplicate = await pool.query(
        "SELECT id FROM users WHERE lower(email) = lower($1) OR phone = $2 LIMIT 1",
        [email, phone]
      );
      if (duplicate.rowCount && duplicate.rowCount > 0) {
        console.log("\nAn account with this email or phone already exists. Please run setup again with different details.");
        process.exitCode = 1;
        return;
      }

      let password = "";
      while (true) {
        password = await prompter.askHidden("Owner password (8+ chars, upper, lower, number, symbol): ");
        if (password.length > LIMITS.password) {
          console.log(`Password must be ${LIMITS.password} characters or fewer.`);
          continue;
        }
        if (!PASSWORD_RE.test(password)) {
          console.log("Password must be 8+ characters with uppercase, lowercase, number, and symbol.");
          continue;
        }
        const confirm = await prompter.askHidden("Confirm password: ");
        if (password !== confirm) {
          console.log("Passwords do not match. Please try again.");
          continue;
        }
        break;
      }

      const hash = await bcrypt.hash(password, 10);
      await pool.query(
        "INSERT INTO users (name, email, phone, password_hash, role_id) VALUES ($1, $2, $3, $4, $5)",
        [name, email, phone, hash, ownerRoleId]
      );
      console.log(`\nOwner account created: ${name} <${email}>`);
    } else {
      console.log("\nSkipped owner account creation.");
    }

    console.log("\nSetup complete. You can now start the app with `npm run dev` or `npm run build && npm start`.\n");
  } finally {
    prompter.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("\nSetup failed:", err?.message || err);
  process.exit(1);
});
