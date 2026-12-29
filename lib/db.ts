import { createClient, type Client, type InValue } from "@libsql/client";

// En local : fichier SQLite "local.db". Sur Vercel : base Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN).
let client: Client | null = null;
let ready: Promise<void> | null = null;

// Colonnes communes aux enregistrements du PMS : auteur, date de saisie, annulation (jamais de suppression)
const TRACE = `author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    cancelled_at TEXT,
    cancel_reason TEXT`;

// Idem pour les tables ajoutées en v2 : on garde aussi QUI a annulé la saisie
const TRACE_BY = `${TRACE},
    cancelled_by TEXT NOT NULL DEFAULT ''`;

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
  /* ---- Évolution « maquette v2 » : tables ajoutées, aucune table existante n'est modifiée ici (voir MIGRATIONS) ---- */
  `CREATE TABLE IF NOT EXISTS team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS instruments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'thermometre',
    tolerance REAL NOT NULL DEFAULT 1,
    frequency TEXT NOT NULL DEFAULT 'mois',
    equipment_id INTEGER,
    status TEXT NOT NULL DEFAULT 'ok',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS instrument_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    instrument_id INTEGER NOT NULL,
    reference REAL,
    reading REAL,
    gap REAL NOT NULL DEFAULT 0,
    ok INTEGER NOT NULL,
    ${TRACE_BY}
  )`,
  `CREATE TABLE IF NOT EXISTS analysis_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    target_kind TEXT NOT NULL DEFAULT 'produit',
    germs TEXT NOT NULL DEFAULT '',
    per_month INTEGER NOT NULL DEFAULT 1,
    lab TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id INTEGER,
    batch_id INTEGER,
    target TEXT NOT NULL,
    germs TEXT NOT NULL DEFAULT '',
    lab TEXT NOT NULL DEFAULT '',
    sent_on TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'attente',
    ${TRACE_BY}
  )`,
  `CREATE TABLE IF NOT EXISTS stock_moves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    batch_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    ${TRACE_BY}
  )`,
  // Périodes sans activité (congés, fermeture saisonnière, tarissement) : pas de relevés attendus
  `CREATE TABLE IF NOT EXISTS inactivity_periods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    start_on TEXT NOT NULL,
    end_on TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    ${TRACE_BY}
  )`,
  `CREATE TABLE IF NOT EXISTS nonconformity_batches (
    nc_id INTEGER NOT NULL,
    batch_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    PRIMARY KEY (nc_id, batch_id)
  )`,
  `CREATE INDEX IF NOT EXISTS i_nc_batches ON nonconformity_batches(batch_id)`,
  // Étapes de mise en place du PMS (proposées au démarrage, cochées au fil du temps)
  `CREATE TABLE IF NOT EXISTS setup_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    step_key TEXT NOT NULL,
    label TEXT NOT NULL,
    hint TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo',
    done_at TEXT,
    UNIQUE (user_id, step_key)
  )`,
  // Relevés notés hors ligne : identifiant donné par le téléphone, pour ne jamais les enregistrer deux fois
  `CREATE TABLE IF NOT EXISTS offline_receipts (
    client_id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  // Plans de maintenance, de gestion des nuisibles et autres contrôles : une ligne par contrôle prévu
  `CREATE TABLE IF NOT EXISTS controls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'mois',
    next_on TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  // Relevés de ces contrôles, et relevés ponctuels (« Ajouter un relevé ») de tous les types : conforme ou non
  `CREATE TABLE IF NOT EXISTS control_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    control_id INTEGER,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    value TEXT NOT NULL DEFAULT '',
    conform INTEGER NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    proof TEXT NOT NULL DEFAULT '',
    ${TRACE_BY}
  )`,
  `CREATE INDEX IF NOT EXISTS i_control_records ON control_records(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS i_moves ON stock_moves(user_id, batch_id)`,
  `CREATE INDEX IF NOT EXISTS i_samples ON samples(user_id, status)`,
  // Prélèvements définis dans une analyse du plan (ex. siphon, plan de travail) : à faire un par un à chaque période
  `CREATE TABLE IF NOT EXISTS analysis_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0
  )`,
  // Prélèvement validé pour une série (samples) : fait ou non, avec un commentaire
  `CREATE TABLE IF NOT EXISTS sample_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    sample_id INTEGER NOT NULL,
    point_id INTEGER,
    label TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 1,
    comment TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  // Diagramme de fabrication d'une recette (facultatif) et ses étapes, dans l'ordre
  `CREATE TABLE IF NOT EXISTS recipe_diagrams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    recipe_id INTEGER NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS diagram_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    diagram_id INTEGER NOT NULL,
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    critical INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS i_diagram_steps ON diagram_steps(diagram_id, position)`,
  `CREATE INDEX IF NOT EXISTS i_analysis_points ON analysis_points(user_id, plan_id)`,
  `CREATE INDEX IF NOT EXISTS i_sample_points ON sample_points(sample_id)`,
];

/** Colonnes ajoutées après la mise en ligne : ajoutées une fois, l'erreur « colonne déjà présente » est ignorée */
const MIGRATIONS = [
  `ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`,

  // Démarrage (les comptes existants n'ont pas à le passer). La colonne `mode` n'est plus utilisée : tout est affiché pour tout le monde
  `ALTER TABLE users ADD COLUMN onboarded INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE users ADD COLUMN mode TEXT NOT NULL DEFAULT 'complet'`,
  `ALTER TABLE users ADD COLUMN sells_to TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN team_size TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN volume TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN flex INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE users ADD COLUMN limits_ok INTEGER NOT NULL DEFAULT 1`,
  // Plan d'analyses : fréquence en mois (1 = chaque mois, 3 = trimestriel…)
  `ALTER TABLE analysis_plan ADD COLUMN every_months INTEGER NOT NULL DEFAULT 1`,
  // Qui a annulé une saisie
  ...["receptions", "batches", "sales", "readings", "cleanings", "daily_checks", "analyses"].map(
    (t) => `ALTER TABLE ${t} ADD COLUMN cancelled_by TEXT NOT NULL DEFAULT ''`,
  ),
  // Entrées : lait de la ferme, ingrédient, emballage
  `ALTER TABLE receptions ADD COLUMN kind TEXT NOT NULL DEFAULT 'matiere'`,
  `ALTER TABLE suppliers ADD COLUMN kind TEXT NOT NULL DEFAULT ''`,
  // Fabrication : quantités chiffrées pour le bilan de lot et le rendement
  `ALTER TABLE batches ADD COLUMN qty_made INTEGER`,
  `ALTER TABLE batches ADD COLUMN milk_l REAL`,
  `ALTER TABLE batches ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0`,
  // Lot marqué épuisé à la main (plus rien en stock, même sans quantités chiffrées)
  `ALTER TABLE batches ADD COLUMN sold_out INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE sales ADD COLUMN qty_num INTEGER`,
  `ALTER TABLE sales ADD COLUMN bl_no TEXT NOT NULL DEFAULT ''`,
  // Plan de nettoyage : méthode et personne responsable
  `ALTER TABLE cleaning_plan ADD COLUMN method TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE cleaning_plan ADD COLUMN assignee TEXT NOT NULL DEFAULT ''`,
  // Non-conformités : famille, niveau (1 à 3), où sont les produits, danger, action préventive
  `ALTER TABLE nonconformities ADD COLUMN category TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE nonconformities ADD COLUMN level INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE nonconformities ADD COLUMN products_where TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE nonconformities ADD COLUMN danger TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE nonconformities ADD COLUMN prevention TEXT NOT NULL DEFAULT ''`,
  // Analyses : lien avec le prélèvement d'origine
  `ALTER TABLE analyses ADD COLUMN sample_id INTEGER`,
  // Administrateurs nommés depuis l'espace Admin
  `ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0`,
  // Nettoyage : conforme ou non (non conforme = non-conformité ouverte)
  `ALTER TABLE cleanings ADD COLUMN conform INTEGER NOT NULL DEFAULT 1`,
  // Fiche atelier : description courte de l'activité
  `ALTER TABLE users ADD COLUMN description TEXT NOT NULL DEFAULT ''`,
  // Description libre (pré-remplie au démarrage avec le repère du secteur)
  `ALTER TABLE equipment ADD COLUMN description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE instruments ADD COLUMN description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE analysis_plan ADD COLUMN description TEXT NOT NULL DEFAULT ''`,
  // Commentaire du résultat d'analyse ; statut « prelevement » = prélèvements en cours (puis « attente », puis « rendu »)
  `ALTER TABLE samples ADD COLUMN notes TEXT NOT NULL DEFAULT ''`,
  // Recettes : type (valeurs proposées), points critiques datés (pour savoir quels lots les attendent) avec leur action corrective
  `ALTER TABLE recipes ADD COLUMN category TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recipe_checks ADD COLUMN action TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recipe_checks ADD COLUMN created_at TEXT NOT NULL DEFAULT ''`,
  // Enregistrement d'un point critique sur un lot : quel point, qui, quand, action menée si hors limites
  `ALTER TABLE batch_checks ADD COLUMN check_id INTEGER`,
  `ALTER TABLE batch_checks ADD COLUMN action TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE batch_checks ADD COLUMN author TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE batch_checks ADD COLUMN created_at TEXT NOT NULL DEFAULT ''`,
  // Points critiques corrigés après coup : chaque correction garde l'ancienne valeur, l'auteur, la date et le motif
  `ALTER TABLE batch_checks ADD COLUMN corrections TEXT NOT NULL DEFAULT ''`,
  // Analyses : rattachées à une recette (analyse produit, vérification de la DLC) ; lot prélevé pour chaque prélèvement
  `ALTER TABLE analysis_plan ADD COLUMN recipe_id INTEGER`,
  `ALTER TABLE sample_points ADD COLUMN batch_id INTEGER`,
];

/** Tables rattachées à un compte (colonne user_id) : effacées avec lui quand un administrateur supprime le compte */
export const USER_TABLES = [
  "suppliers", "clients", "receptions", "recipes", "recipe_checks", "batches", "batch_inputs", "batch_checks", "sales",
  "equipment", "readings", "cleaning_plan", "cleanings", "daily_checks", "nonconformities", "nonconformity_batches",
  "analyses", "password_resets", "team_members", "instruments", "instrument_checks", "analysis_plan", "samples",
  "stock_moves", "setup_steps", "offline_receipts", "controls", "control_records", "analysis_points", "sample_points",
  "recipe_diagrams", "diagram_steps", "inactivity_periods",
] as const;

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
      // Anciennes non-conformités : rattache les lots cités dans le texte « batch_codes » (sans doublon, rejouable)
      .then(() =>
        c.execute(
          `INSERT OR IGNORE INTO nonconformity_batches (nc_id, batch_id, user_id)
           SELECT n.id, b.id, n.user_id FROM nonconformities n JOIN batches b ON b.user_id = n.user_id
           WHERE n.batch_codes != '' AND instr(n.batch_codes, b.code) > 0`,
        ).catch(() => undefined),
      )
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
export const CANCELLABLE = [
  "receptions", "batches", "sales", "readings", "cleanings", "daily_checks", "analyses",
  "instrument_checks", "samples", "stock_moves", "control_records", "inactivity_periods",
] as const;
export type Cancellable = (typeof CANCELLABLE)[number];
