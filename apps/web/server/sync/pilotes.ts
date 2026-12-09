import { PGlite } from "@electric-sql/pglite";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { type BaseDonnees, migrer } from "./base";

/**
 * Connexion pour le développement et les tests : Neon si une URL est fournie,
 * sinon PostgreSQL embarqué (PGlite), dans un dossier ou en mémoire.
 * Imports statiques : ce module est chargé par le serveur Vite, qui ne permet pas
 * d'imports dynamiques après le chargement. En production, voir api/index.ts (Neon seul).
 */
export async function connecterLocal({ url, dossier }: { url?: string; dossier?: string } = {}): Promise<BaseDonnees> {
  const base: BaseDonnees = url ? drizzleNeon(neon(url)) : drizzlePglite(new PGlite(dossier));
  await migrer(base);
  return base;
}
