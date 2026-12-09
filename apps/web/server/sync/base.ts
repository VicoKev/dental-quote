import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { bigint, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Schéma                                                              */
/* ------------------------------------------------------------------ */

export const comptes = pgTable("comptes", {
  id: text("id").primaryKey(),
  cabinetId: text("cabinet_id").notNull().unique(),
  email: text("email").notNull().unique(),
  motDePasse: text("mot_de_passe").notNull(),
  echecs: integer("echecs").notNull().default(0),
  bloqueJusqua: timestamp("bloque_jusqua", { withTimezone: true }),
  creeLe: timestamp("cree_le", { withTimezone: true }).notNull().defaultNow(),
});

export const appareils = pgTable(
  "appareils",
  {
    id: text("id").primaryKey(),
    cabinetId: text("cabinet_id").notNull(),
    lettre: text("lettre").notNull(),
    nom: text("nom").notNull(),
    jetonHash: text("jeton_hash").unique(),
    compteurs: jsonb("compteurs").$type<Record<string, number>>().notNull().default({}),
    creeLe: timestamp("cree_le", { withTimezone: true }).notNull().defaultNow(),
    vuLe: timestamp("vu_le", { withTimezone: true }).notNull().defaultNow(),
    revoqueLe: timestamp("revoque_le", { withTimezone: true }),
  },
  (t) => [uniqueIndex("appareils_lettre").on(t.cabinetId, t.lettre)],
);

export const invitations = pgTable("invitations", {
  codeHash: text("code_hash").primaryKey(),
  cabinetId: text("cabinet_id").notNull(),
  expireLe: timestamp("expire_le", { withTimezone: true }).notNull(),
  utiliseLe: timestamp("utilise_le", { withTimezone: true }),
});

/**
 * Tous les enregistrements synchronisés (cabinets, modèles, devis), en JSON.
 * `seq` croît à chaque écriture acceptée : c'est le curseur de réception des appareils.
 */
export const enregistrements = pgTable(
  "enregistrements",
  {
    table: text("table_nom").notNull(),
    id: text("id").notNull(),
    cabinetId: text("cabinet_id").notNull(),
    hlc: text("hlc").notNull(),
    donnees: jsonb("donnees").$type<Record<string, unknown>>().notNull(),
    seq: bigint("seq", { mode: "number" }).notNull().default(sql`nextval('seq_sync')`),
  },
  (t) => [primaryKey({ columns: [t.table, t.id] }), index("enregistrements_curseur").on(t.cabinetId, t.seq)],
);

/** Création idempotente des tables (exécutée au démarrage : quelques requêtes sans effet si tout existe). */
const MIGRATION = [
  `CREATE SEQUENCE IF NOT EXISTS seq_sync`,
  `CREATE TABLE IF NOT EXISTS comptes (
    id text PRIMARY KEY,
    cabinet_id text NOT NULL UNIQUE,
    email text NOT NULL UNIQUE,
    mot_de_passe text NOT NULL,
    echecs integer NOT NULL DEFAULT 0,
    bloque_jusqua timestamptz,
    cree_le timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS appareils (
    id text PRIMARY KEY,
    cabinet_id text NOT NULL,
    lettre text NOT NULL,
    nom text NOT NULL,
    jeton_hash text UNIQUE,
    compteurs jsonb NOT NULL DEFAULT '{}'::jsonb,
    cree_le timestamptz NOT NULL DEFAULT now(),
    vu_le timestamptz NOT NULL DEFAULT now(),
    revoque_le timestamptz
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS appareils_lettre ON appareils (cabinet_id, lettre)`,
  `CREATE TABLE IF NOT EXISTS invitations (
    code_hash text PRIMARY KEY,
    cabinet_id text NOT NULL,
    expire_le timestamptz NOT NULL,
    utilise_le timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS enregistrements (
    table_nom text NOT NULL,
    id text NOT NULL,
    cabinet_id text NOT NULL,
    hlc text COLLATE "C" NOT NULL,
    donnees jsonb NOT NULL,
    seq bigint NOT NULL DEFAULT nextval('seq_sync'),
    PRIMARY KEY (table_nom, id)
  )`,
  `CREATE INDEX IF NOT EXISTS enregistrements_curseur ON enregistrements (cabinet_id, seq)`,
];

// oxlint-disable-next-line typescript/no-explicit-any -- type commun aux pilotes Neon et PGlite
export type BaseDonnees = PgDatabase<PgQueryResultHKT, any>;

export async function migrer(base: BaseDonnees): Promise<void> {
  for (const instruction of MIGRATION) await base.execute(sql.raw(instruction));
}
