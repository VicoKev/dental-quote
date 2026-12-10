import {
  type AppareilListe,
  type Changement,
  type ErreurApiSync,
  type ReponseConnexion,
  LIMITE_PUSH,
  OCTETS_MAX_ECHANGE,
  prendreDansBudget,
  type ReponsePull,
  type ReponsePush,
  RequetePush,
  type TableSync,
  verifierEnregistrement,
} from "@dental-quote/core";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { z } from "zod";
import { appareils, type BaseDonnees, comptes, enregistrements, invitations } from "./base";
import {
  empreinte,
  hacherMotDePasse,
  lettreAppareil,
  normaliserCode,
  nouveauCode,
  nouveauJeton,
  verifierMotDePasse,
} from "./securite";

export type ErreurSync = ErreurApiSync;
export type { AppareilListe, ReponseConnexion };

export type OptionsSync = {
  /** Paramètres scrypt (allégés dans les tests). */
  hachage?: { N: number; r: number; p: number };
  maintenant?: () => Date;
};

const TAILLE_PULL = 200;
const DUREE_INVITATION_MS = 10 * 60 * 1000;
const ECHECS_MAX = 5;
const BLOCAGE_MS = 15 * 60 * 1000;

const Appareil = z.object({
  id: z.string().min(8).max(64),
  nom: z.string().trim().min(1).max(60),
  compteurs: z.record(z.string().regex(/^\d{4}$/), z.number().int().min(0)).optional(),
});
const Email = z.string().trim().toLowerCase().email().max(200);
const MotDePasse = z.string().min(8, "Mot de passe : 8 caractères au minimum.").max(200);

const Inscription = z.object({ email: Email, motDePasse: MotDePasse, cabinetId: z.string().min(8).max(64), appareil: Appareil });
const Connexion = z.object({ email: Email, motDePasse: z.string().min(1).max(200), appareil: Appareil });
const UtiliserInvitation = z.object({ code: z.string().min(4).max(20), appareil: Appareil });

const fusionnerCompteurs = (a: Record<string, number>, b: Record<string, number> = {}) => {
  const r = { ...a };
  for (const [annee, n] of Object.entries(b)) r[annee] = Math.max(r[annee] ?? 0, n);
  return r;
};

const erreur = (c: Context, statut: 400 | 401 | 403 | 404 | 409 | 429 | 503, code: string, message: string) =>
  c.json<ErreurSync>({ erreur: code, message }, statut);

const repondre = (c: Context, r: ReponseConnexion | ErreurSync) =>
  "erreur" in r ? erreur(c, r.erreur === "revoque" ? 403 : 409, r.erreur, r.message) : c.json<ReponseConnexion>(r);

type Variables = { appareil: typeof appareils.$inferSelect };

export function routesSync(base: () => Promise<BaseDonnees> | undefined, options: OptionsSync = {}) {
  const app = new Hono<{ Variables: Variables & { base: BaseDonnees } }>();
  const maintenant = options.maintenant ?? (() => new Date());

  // Middlewares limités aux chemins de la synchronisation : monté sous /api, un « * » toucherait aussi l'assistant.
  const CHEMINS = ["/auth/*", "/appareils", "/appareils/*", "/sync/*"];
  for (const chemin of CHEMINS) {
    app.use(chemin, async (c, suite) => {
      let b: BaseDonnees | undefined;
      try {
        b = await base();
      } catch (e) {
        console.error("[sync] base injoignable :", e instanceof Error ? e.message : e);
        return erreur(c, 503, "indisponible", "Le serveur de synchronisation est momentanément indisponible. Vos devis restent sur cet appareil.");
      }
      if (!b) return erreur(c, 503, "non_configure", "La synchronisation n'est pas configurée sur le serveur.");
      c.set("base", b);
      await suite();
    });
  }

  /** Enregistre un appareil dans un cabinet (nouvelle lettre), ou reconnecte un appareil connu. */
  async function enregistrerAppareil(b: BaseDonnees, cabinetId: string, a: z.infer<typeof Appareil>): Promise<ReponseConnexion | ErreurSync> {
    const jeton = nouveauJeton();
    const [existant] = await b.select().from(appareils).where(eq(appareils.id, a.id));
    if (existant) {
      if (existant.cabinetId !== cabinetId) return { erreur: "appareil_autre_cabinet", message: "Cet appareil est déjà rattaché à un autre cabinet." };
      if (existant.revoqueLe) return { erreur: "revoque", message: "Cet appareil a été retiré du cabinet." };
      const compteurs = fusionnerCompteurs(existant.compteurs, a.compteurs);
      await b.update(appareils).set({ jetonHash: empreinte(jeton), nom: a.nom, compteurs, vuLe: maintenant() }).where(eq(appareils.id, a.id));
      return { jeton, cabinetId, appareil: { id: a.id, lettre: existant.lettre, nom: a.nom, compteurs } };
    }
    // Lettre suivante (les lettres des appareils retirés ne sont jamais réattribuées).
    // En cas de course entre deux enregistrements simultanés, l'index unique refuse l'un d'eux : on réessaie.
    for (let essai = 0; essai < 3; essai++) {
      const [{ n } = { n: 0 }] = await b
        .select({ n: sql<number>`count(*)::int` })
        .from(appareils)
        .where(eq(appareils.cabinetId, cabinetId));
      const lettre = lettreAppareil(n + essai);
      try {
        await b.insert(appareils).values({ id: a.id, cabinetId, lettre, nom: a.nom, jetonHash: empreinte(jeton), compteurs: a.compteurs ?? {} });
        return { jeton, cabinetId, appareil: { id: a.id, lettre, nom: a.nom, compteurs: a.compteurs ?? {} } };
      } catch {
        // lettre prise entre-temps
      }
    }
    return { erreur: "conflit", message: "Enregistrement de l'appareil impossible pour le moment. Réessayez." };
  }


  /* ---------------------------- Compte ---------------------------- */

  app.post("/auth/inscription", async (c) => {
    const r = Inscription.safeParse(await c.req.json().catch(() => null));
    if (!r.success) return erreur(c, 400, "requete", r.error.issues[0]?.message ?? "Requête invalide.");
    const b = c.get("base");
    const { email, motDePasse, cabinetId, appareil } = r.data;
    const [deja] = await b.select({ id: comptes.id }).from(comptes).where(eq(comptes.email, email));
    if (deja) return erreur(c, 409, "email_pris", "Un compte existe déjà avec cette adresse. Connectez-vous plutôt.");
    try {
      await b.insert(comptes).values({ id: crypto.randomUUID(), cabinetId, email, motDePasse: await hacherMotDePasse(motDePasse, options.hachage) });
    } catch {
      return erreur(c, 409, "email_pris", "Un compte existe déjà avec cette adresse ou pour ce cabinet.");
    }
    return repondre(c, await enregistrerAppareil(b, cabinetId, appareil));
  });

  app.post("/auth/connexion", async (c) => {
    const r = Connexion.safeParse(await c.req.json().catch(() => null));
    if (!r.success) return erreur(c, 400, "requete", "Adresse e-mail ou mot de passe invalide.");
    const b = c.get("base");
    const { email, motDePasse, appareil } = r.data;
    const [compte] = await b.select().from(comptes).where(eq(comptes.email, email));
    const incorrect = () => erreur(c, 401, "identifiants", "Adresse e-mail ou mot de passe incorrect.");
    if (!compte) {
      await hacherMotDePasse(motDePasse, options.hachage); // même durée qu'un vrai essai : ne révèle pas si le compte existe
      return incorrect();
    }
    if (compte.bloqueJusqua && compte.bloqueJusqua > maintenant()) {
      return erreur(c, 429, "bloque", "Trop d'essais. Réessayez dans quelques minutes.");
    }
    if (!(await verifierMotDePasse(motDePasse, compte.motDePasse))) {
      const echecs = compte.echecs + 1;
      await b
        .update(comptes)
        .set(echecs >= ECHECS_MAX ? { echecs: 0, bloqueJusqua: new Date(maintenant().getTime() + BLOCAGE_MS) } : { echecs })
        .where(eq(comptes.id, compte.id));
      return incorrect();
    }
    if (compte.echecs > 0 || compte.bloqueJusqua) await b.update(comptes).set({ echecs: 0, bloqueJusqua: null }).where(eq(comptes.id, compte.id));
    return repondre(c, await enregistrerAppareil(b, compte.cabinetId, appareil));
  });

  app.post("/auth/invitation/utiliser", async (c) => {
    const r = UtiliserInvitation.safeParse(await c.req.json().catch(() => null));
    if (!r.success) return erreur(c, 400, "requete", "Code d'invitation invalide.");
    const b = c.get("base");
    // Consommation atomique : un code ne sert qu'une fois, même avec deux essais simultanés.
    const [invitation] = await b
      .update(invitations)
      .set({ utiliseLe: maintenant() })
      .where(
        and(
          eq(invitations.codeHash, empreinte(normaliserCode(r.data.code))),
          isNull(invitations.utiliseLe),
          gt(invitations.expireLe, maintenant()),
        ),
      )
      .returning({ cabinetId: invitations.cabinetId });
    if (!invitation) return erreur(c, 404, "code_invalide", "Code inconnu, expiré ou déjà utilisé. Demandez-en un nouveau.");
    return repondre(c, await enregistrerAppareil(b, invitation.cabinetId, r.data.appareil));
  });

  /* ----------------------- Routes authentifiées ----------------------- */

  const authentifie = app;
  const exigerAppareil = createMiddleware<{ Variables: Variables & { base: BaseDonnees } }>(async (c, suite) => {
    const jeton = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!jeton) return erreur(c, 401, "non_connecte", "Connexion requise.");
    const b = c.get("base");
    const [appareil] = await b.select().from(appareils).where(eq(appareils.jetonHash, empreinte(jeton)));
    if (!appareil) return erreur(c, 401, "non_connecte", "Session expirée : reconnectez cet appareil.");
    if (appareil.revoqueLe) return erreur(c, 403, "revoque", "Cet appareil a été retiré du cabinet.");
    // « Vu le » : mis à jour au plus toutes les 5 minutes, pour limiter les écritures.
    if (maintenant().getTime() - appareil.vuLe.getTime() > 5 * 60 * 1000) {
      await b.update(appareils).set({ vuLe: maintenant() }).where(eq(appareils.id, appareil.id));
    }
    c.set("appareil", appareil);
    await suite();
  });
  for (const chemin of ["/auth/deconnexion", "/auth/invitation", "/appareils", "/appareils/*", "/sync/*"]) authentifie.use(chemin, exigerAppareil);

  authentifie.post("/auth/deconnexion", async (c) => {
    // L'appareil garde sa lettre et ses compteurs : il pourra se reconnecter.
    await c.get("base").update(appareils).set({ jetonHash: null }).where(eq(appareils.id, c.get("appareil").id));
    return c.json({ ok: true });
  });

  authentifie.post("/auth/invitation", async (c) => {
    const code = nouveauCode();
    const expireLe = new Date(maintenant().getTime() + DUREE_INVITATION_MS);
    await c.get("base").insert(invitations).values({ codeHash: empreinte(code), cabinetId: c.get("appareil").cabinetId, expireLe });
    return c.json({ code, expireLe: expireLe.toISOString() });
  });

  authentifie.get("/appareils", async (c) => {
    const moi = c.get("appareil");
    const liste = await c
      .get("base")
      .select()
      .from(appareils)
      .where(eq(appareils.cabinetId, moi.cabinetId))
      .orderBy(asc(appareils.creeLe));
    return c.json<AppareilListe[]>(
      liste.map((a) => ({
        id: a.id,
        nom: a.nom,
        lettre: a.lettre,
        creeLe: a.creeLe.toISOString(),
        vuLe: a.vuLe.toISOString(),
        revoque: !!a.revoqueLe,
        actuel: a.id === moi.id,
      })),
    );
  });

  authentifie.delete("/appareils/:id", async (c) => {
    const moi = c.get("appareil");
    const [retire] = await c
      .get("base")
      .update(appareils)
      // Le jeton est gardé : l'appareil retiré reçoit « revoque » et efface ses données.
      .set({ revoqueLe: maintenant() })
      .where(and(eq(appareils.id, c.req.param("id")), eq(appareils.cabinetId, moi.cabinetId), isNull(appareils.revoqueLe)))
      .returning({ id: appareils.id });
    if (!retire) return erreur(c, 404, "introuvable", "Appareil introuvable.");
    return c.json({ ok: true });
  });

  /* ---------------------------- Synchronisation ---------------------------- */

  authentifie.post(
    "/sync/push",
    bodyLimit({ maxSize: 4 * 1024 * 1024, onError: (c) => erreur(c, 400, "trop_lourd", "Envoi trop volumineux.") }),
    async (c) => {
      const r = RequetePush.safeParse(await c.req.json().catch(() => null));
      if (!r.success) return erreur(c, 400, "requete", `Envoi invalide (${LIMITE_PUSH} changements au maximum).`);
      const b = c.get("base");
      const moi = c.get("appareil");

      // Contrôle de chaque enregistrement, puis une seule version par clé (la plus récente).
      const refuses: ReponsePush["refuses"] = [];
      const parCle = new Map<string, { table: TableSync; id: string; hlc: string; donnees: Record<string, unknown> }>();
      for (const { table, record } of r.data.changements) {
        const id = String(record.id ?? "");
        const probleme = record.cabinetId !== moi.cabinetId ? "cabinet différent" : verifierEnregistrement(table, record);
        if (probleme) {
          refuses.push({ table, id, erreur: probleme });
          continue;
        }
        const hlc = String(record.hlc);
        const cle = `${table}/${id}`;
        if ((parCle.get(cle)?.hlc ?? "") < hlc) parCle.set(cle, { table, id, hlc, donnees: record });
      }

      let acceptes = 0;
      const lignes = [...parCle.values()].map((l) => ({ ...l, cabinetId: moi.cabinetId }));
      if (lignes.length > 0) {
        // La dernière modification l'emporte : on n'écrase que si l'horodatage reçu est plus récent,
        // et jamais un enregistrement d'un autre cabinet.
        const ecrits = await b
          .insert(enregistrements)
          .values(lignes)
          .onConflictDoUpdate({
            target: [enregistrements.table, enregistrements.id],
            set: { hlc: sql`excluded.hlc`, donnees: sql`excluded.donnees`, seq: sql`nextval('seq_sync')` },
            // Comparaison octet par octet (COLLATE "C") : l'ordre des HLC ne doit pas dépendre de la langue du serveur.
            setWhere: sql`${enregistrements.cabinetId} = excluded.cabinet_id AND excluded.hlc COLLATE "C" > ${enregistrements.hlc} COLLATE "C"`,
          })
          .returning({ id: enregistrements.id });
        acceptes = ecrits.length;
      }
      if (r.data.compteurs) {
        await b.update(appareils).set({ compteurs: fusionnerCompteurs(moi.compteurs, r.data.compteurs) }).where(eq(appareils.id, moi.id));
      }
      return c.json<ReponsePush>({ acceptes, refuses });
    },
  );

  authentifie.get("/sync/pull", async (c) => {
    const depuis = Math.max(0, Number(c.req.query("since")) || 0);
    const lignes = await c
      .get("base")
      .select({
        table: enregistrements.table,
        donnees: enregistrements.donnees,
        seq: enregistrements.seq,
        octets: sql<number>`octet_length(${enregistrements.donnees}::text)`.mapWith(Number),
      })
      .from(enregistrements)
      .where(and(eq(enregistrements.cabinetId, c.get("appareil").cabinetId), gt(enregistrements.seq, depuis)))
      .orderBy(asc(enregistrements.seq))
      .limit(TAILLE_PULL);
    // Page bornée en taille : la réponse doit rester sous la limite de Vercel (4,5 Mo).
    const page = prendreDansBudget(lignes, OCTETS_MAX_ECHANGE, (l) => l.octets);
    return c.json<ReponsePull>({
      changements: page.map((l) => ({ table: l.table as TableSync, record: l.donnees }) satisfies Changement),
      curseur: page.at(-1)?.seq ?? depuis,
      encore: page.length < lignes.length || lignes.length === TAILLE_PULL,
    });
  });

  return app;
}

/** Purge serveur : devis non modifiés depuis `purgeJours` du cabinet (90 par défaut). */
export async function purgerServeur(b: BaseDonnees): Promise<number> {
  const r = await b.execute(sql`
    DELETE FROM enregistrements d
    WHERE d.table_nom = 'devis'
      AND (d.donnees->>'updatedAt')::timestamptz < now() - make_interval(days => COALESCE((
        SELECT (c.donnees->>'purgeJours')::int FROM enregistrements c
        WHERE c.table_nom = 'cabinets' AND c.id = d.cabinet_id
      ), 90))
    RETURNING d.id`);
  return (r as unknown as { rows?: unknown[] }).rows?.length ?? 0;
}
