import { sql } from "drizzle-orm";
import { pgTable, serial, timestamp, numeric, integer, jsonb, varchar, boolean } from "drizzle-orm/pg-core";

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 50 }).notNull().unique(),
  color: varchar("color", { length: 7 }).notNull().default("#ff4500"),
  textColor: varchar("text_color", { length: 7 }).notNull().default("#ffffff"),
  permissions: jsonb("permissions").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at").defaultNow(),
});
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  email: varchar("email", { length: 254 }).notNull().unique(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  roleId: integer("role_id"),
  tokenVersion: integer("token_version").notNull().default(0),
  otp: jsonb("otp").$type<any>(),
  createdAt: timestamp("created_at").defaultNow(),
});
export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 254 }),
  createdAt: timestamp("created_at").defaultNow(),
});
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow(),
});
export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  description: varchar("description", { length: 1000 }).notNull().default(""),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  imagePath: varchar("image_path", { length: 255 }),
  categoryId: integer("category_id"),
  sku: varchar("sku", { length: 50 }),
  stock: integer("stock").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});
export const bills = pgTable("bills", {
  id: serial("id").primaryKey(),
  number: varchar("number", { length: 50 }).notNull().unique(),
  customerId: integer("customer_id"),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 254 }),
  total: numeric("total", { precision: 10, scale: 2 }).notNull(),
  status: varchar("status", { length: 30 }).default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});
export const billItems = pgTable("bill_items", {
  id: serial("id").primaryKey(),
  billId: integer("bill_id"),
  productId: integer("product_id"),
  itemName: varchar("item_name", { length: 120 }),
  quantity: integer("quantity"),
  discount: integer("discount").default(0),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
});
export const cart = pgTable("cart", {
  id: integer("id").primaryKey(),
  items: jsonb("items").$type<any[]>().notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export const appSettings = pgTable("app_settings", {
  id: serial("id").primaryKey(),
  appName: varchar("app_name", { length: 100 }).default("Bill-In"),
  salesMode: varchar("sales_mode", { length: 50 }).notNull().default("retail"),
  signupEnabled: boolean("signup_enabled").notNull().default(false),
  autoUpdateEnabled: boolean("auto_update_enabled").notNull().default(true),
  rateLimitEnabled: boolean("rate_limit_enabled").notNull().default(true),
  rateLimitWindowSeconds: integer("rate_limit_window_seconds").notNull().default(900),
  rateLimitMax: integer("rate_limit_max").notNull().default(300),
  authRateLimitMax: integer("auth_rate_limit_max").notNull().default(5),
  authLockoutSeconds: integer("auth_lockout_seconds").notNull().default(86400),
  themeName: varchar("theme_name", { length: 50 }).notNull().default("Racing Black"),
  primaryColor: varchar("primary_color", { length: 7 }).notNull().default("#ff4500"),
  primaryForegroundColor: varchar("primary_foreground_color", { length: 7 }).notNull().default("#ffffff"),
  backgroundColor: varchar("background_color", { length: 7 }).notNull().default("#1a1a1a"),
  foregroundColor: varchar("foreground_color", { length: 7 }).notNull().default("#f5f5f5"),
  cardColor: varchar("card_color", { length: 7 }).notNull().default("#242424"),
  mutedColor: varchar("muted_color", { length: 7 }).notNull().default("#2a2a2a"),
  mutedForegroundColor: varchar("muted_foreground_color", { length: 7 }).notNull().default("#a3a3a3"),
  borderColor: varchar("border_color", { length: 7 }).notNull().default("#333333"),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  currencySymbol: varchar("currency_symbol", { length: 8 }).notNull().default("$"),
  countryCode: varchar("country_code", { length: 8 }).notNull().default("+91"),
  invoiceHeaderColor: varchar("invoice_header_color", { length: 7 }).notNull().default("#ff4500"),
  invoiceAccentColor: varchar("invoice_accent_color", { length: 7 }).notNull().default("#ff4500"),
  invoiceTextColor: varchar("invoice_text_color", { length: 7 }).notNull().default("#111827"),
  appIconPath: varchar("app_icon_path", { length: 255 }),
  faviconPath: varchar("favicon_path", { length: 255 }),
  printerWidthMm: integer("printer_width_mm").notNull().default(58),
  smtpConfig: jsonb("smtp_config").$type<any>(),
  emailTemplate: jsonb("email_template").$type<any>(),
  emailTemplates: jsonb("email_templates").$type<any>(),
});
