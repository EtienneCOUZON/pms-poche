import { createClient, type Client, type InValue } from "@libsql/client";

// En local : fichier SQLite "local.db". Sur Vercel : base Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN).
let client: Client | null = null;
let ready: Promise<void> | null = null;

// Colonnes communes aux enregistrements du PMS : auteur, date de saisie, annulation (jamais de suppression)
const TRACE = `author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    cancelled_at TEXT,
    cancel_reason TEXT`;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    farm_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    filieres TEXT NOT NULL DEFAULT '',
    statut TEXT NOT NULL DEFAULT 'remise_directe',
    agrement TEXT NOT NULL DEFAULT '',
    responsable TEXT NOT NULL DEFAULT '',
    newsletter INTEGER NOT NULL DEFAULT 1,
    newsletter_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    statut TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    distance_km REAL
  )`,
  `CREATE TABLE IF NOT EXISTS receptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    product TEXT NOT NULL,
    lot TEXT NOT NULL DEFAULT '',
    dlc TEXT NOT NULL DEFAULT '',
    quantity TEXT NOT NULL DEFAULT '',
    temp REAL,
    visual_ok INTEGER NOT NULL DEFAULT 1,
    decision TEXT NOT NULL DEFAULT 'accepte',
    bl_ref TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    ingredients TEXT NOT NULL DEFAULT '',
    allergens TEXT NOT NULL DEFAULT '',
    dlc_days INTEGER NOT NULL DEFAULT 7,
    dlc_type TEXT NOT NULL DEFAULT 'DLC',
    storage TEXT NOT NULL DEFAULT 'À conserver entre 0 et +4 °C',
    net_weight TEXT NOT NULL DEFAULT '',
    raw_milk INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS recipe_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    recipe_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    min_val REAL,
    max_val REAL
  )`,
  `CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    recipe_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    made_on TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    raw_lots TEXT NOT NULL DEFAULT '',
    dlc TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS batch_inputs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    batch_id INTEGER NOT NULL,
    reception_id INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS batch_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    batch_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    min_val REAL,
    max_val REAL,
    value REAL NOT NULL,
    conform INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    batch_id INTEGER NOT NULL,
    client_id INTEGER NOT NULL,
    sold_on TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    temp REAL,
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS equipment (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    min_temp REAL NOT NULL,
    max_temp REAL NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    equipment_id INTEGER NOT NULL,
    value REAL NOT NULL,
    conform INTEGER NOT NULL,
    action TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS cleaning_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    zone TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'jour',
    product TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS cleanings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id INTEGER,
    zone TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS daily_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    day TEXT NOT NULL,
    ok INTEGER NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS nonconformities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'manuel',
    description TEXT NOT NULL,
    batch_codes TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL DEFAULT '',
    product_fate TEXT NOT NULL DEFAULT '',
    ddpp TEXT NOT NULL DEFAULT '',
    closed_at TEXT,
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    lab TEXT NOT NULL DEFAULT '',
    sampled_on TEXT NOT NULL,
    target TEXT NOT NULL,
    batch_code TEXT NOT NULL DEFAULT '',
    germ TEXT NOT NULL,
    result TEXT NOT NULL,
    conform INTEGER NOT NULL,
    report_ref TEXT NOT NULL DEFAULT '',
    ${TRACE}
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS i_batches ON batches(user_id, made_on)`,
  `CREATE INDEX IF NOT EXISTS i_receptions ON receptions(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS i_readings ON readings(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS i_cleanings ON cleanings(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS i_sales ON sales(user_id, batch_id)`,
  `CREATE INDEX IF NOT EXISTS i_inputs ON batch_inputs(batch_id)`,
];

const MIGRATIONS = [`ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`];

export async function getDb(): Promise<Client> {
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL || "file:local.db",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  if (!ready) {
    // Crée les tables au premier appel : aucune migration à lancer à la main.
    const c = client;
    ready = c
      .batch(SCHEMA, "write")
      // Colonnes ajoutées après la mise en ligne : ajoutées une fois, l'erreur « colonne déjà présente » est ignorée
      .then(() => Promise.allSettled(MIGRATIONS.map((sql) => c.execute(sql))))
      .then(() => undefined);
    ready.catch(() => {
      ready = null;
    });
  }
  await ready;
  return client;
}

type Row = Record<string, unknown>;
type Args = InValue[];

export async function all<T = Row>(sql: string, args: Args = []): Promise<T[]> {
  const db = await getDb();
  const res = await db.execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function one<T = Row>(sql: string, args: Args = []): Promise<T | null> {
  const rows = await all<T>(sql, args);
  return rows[0] ?? null;
}

export async function run(sql: string, args: Args = []) {
  const db = await getDb();
  return db.execute({ sql, args });
}

/** Tables dont on peut annuler une ligne (avec motif) — jamais de suppression. */
export const CANCELLABLE = ["receptions", "batches", "sales", "readings", "cleanings", "daily_checks", "analyses"] as const;
export type Cancellable = (typeof CANCELLABLE)[number];
