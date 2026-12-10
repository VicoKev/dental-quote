import {
  type Cabinet,
  type Devis,
  creerDevis,
  praticienParDefaut,
  DISPOSITIONS,
  formaterNumero,
  modelesInitiaux,
  type Template,
} from "@dental-quote/core";
import { Dexie, type Table } from "dexie";
import { demarrerHorloge, tamponner } from "./horloge";
import { genererId, maintenant } from "@/lib/ids";
import { selectionnerPurge } from "@/lib/purge";
import { aEcrire, fusionnerCompteurs, type Sauvegarde } from "@/lib/sauvegarde";

/** Identité de cet appareil (en phase 1, sans serveur : cabinet local, lettre A). */
export type Appareil = {
  deviceId: string;
  cabinetId: string;
  lettre: string;
  compteurs: Record<string, number>;
};

type Meta = { cle: string; valeur: unknown };

class BaseLocale extends Dexie {
  cabinets!: Table<Cabinet, string>;
  templates!: Table<Template, string>;
  devis!: Table<Devis, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super("dental-quote");
    this.version(1).stores({
      cabinets: "id",
      templates: "id, cabinetId",
      devis: "id, cabinetId, statut, updatedAt",
      meta: "cle",
    });
    // v2 : galerie de modèles. Les anciens modèles deviennent « classique »
    // et chaque cabinet reçoit les mises en page qui lui manquent.
    this.version(2)
      .stores({})
      .upgrade(async (tx) => {
        const templates = tx.table<Template, string>("templates");
        const tous = await templates.toArray();
        const t = maintenant();
        await templates.bulkPut(
          tous.filter((m) => !m.disposition).map((m) => ({ ...m, disposition: "classique" as const, updatedAt: t })),
        );
        const cabinets = await tx.table<Cabinet, string>("cabinets").toArray();
        for (const c of cabinets) {
          const presentes = new Set(
            tous.filter((m) => m.cabinetId === c.id && !m.deletedAt).map((m) => m.disposition ?? "classique"),
          );
          const manquants = modelesInitiaux({ cabinetId: c.id, maintenant: t, genererId })
            .filter((m) => !presentes.has(m.disposition))
            .map((m) => ({ ...m, parDefaut: false }));
          await templates.bulkAdd(manquants);
        }
      });
    // v3 : synchronisation. Index sur l'horodatage hybride pour retrouver les modifications à envoyer.
    this.version(3).stores({
      cabinets: "id, hlc",
      templates: "id, cabinetId, hlc",
      devis: "id, cabinetId, statut, updatedAt, hlc",
    });
    tamponner(this.cabinets);
    tamponner(this.templates);
    tamponner(this.devis);
  }
}

export const db = new BaseLocale();

const CLE_APPAREIL = "appareil";
const CLE_ACCUEIL = "accueilTermine";
const CLE_DERNIERE_SAUVEGARDE = "derniereSauvegarde";
const CLE_CODE_ASSISTANT = "codeAssistant";
const CLE_GEMINI = "cleGemini";

/** Code d'accès à l'assistant IA (si le serveur en exige un). Reste sur l'appareil, hors sauvegarde. */
export async function lireCodeAssistant(): Promise<string> {
  return ((await db.meta.get(CLE_CODE_ASSISTANT))?.valeur as string | undefined) ?? "";
}

export async function ecrireCodeAssistant(code: string): Promise<void> {
  const propre = code.trim();
  if (propre) await db.meta.put({ cle: CLE_CODE_ASSISTANT, valeur: propre });
  else await db.meta.delete(CLE_CODE_ASSISTANT);
}

/**
 * Clé Gemini du cabinet, saisie sur cet appareil : ni synchronisée, ni incluse
 * dans les sauvegardes. Elle accompagne chaque demande à l'assistant.
 */
export async function lireCleGemini(): Promise<string> {
  return ((await db.meta.get(CLE_GEMINI))?.valeur as string | undefined) ?? "";
}

export async function ecrireCleGemini(cle: string): Promise<void> {
  const propre = cle.trim();
  if (propre) await db.meta.put({ cle: CLE_GEMINI, valeur: propre });
  else await db.meta.delete(CLE_GEMINI);
}

/** Vrai une fois la présentation de premier lancement terminée ou passée. */
export async function accueilTermine(): Promise<boolean> {
  return (await db.meta.get(CLE_ACCUEIL))?.valeur === true;
}
export async function terminerAccueil(): Promise<void> {
  await db.meta.put({ cle: CLE_ACCUEIL, valeur: true });
}

/** Date ISO du dernier export de sauvegarde (undefined : jamais). */
export async function lireDerniereSauvegarde(): Promise<string | undefined> {
  return (await db.meta.get(CLE_DERNIERE_SAUVEGARDE))?.valeur as string | undefined;
}

export async function lireAppareil(): Promise<Appareil | undefined> {
  const meta = await db.meta.get(CLE_APPAREIL);
  return meta?.valeur as Appareil | undefined;
}

/**
 * Au premier lancement : crée l'identité de l'appareil, un cabinet vide
 * et un template par défaut. Sans effet ensuite.
 */
export async function initialiserBase(): Promise<Appareil> {
  const appareil = await db.transaction("rw", db.meta, db.cabinets, db.templates, async () => {
    const existant = await lireAppareil();
    if (existant) return existant;

    const t = maintenant();
    const cabinetId = genererId();
    const nouveau: Appareil = { deviceId: genererId(), cabinetId, lettre: "A", compteurs: {} };
    demarrerHorloge(nouveau.deviceId);

    await db.cabinets.add({
      id: cabinetId,
      cabinetId,
      updatedAt: t,
      nom: "Mon cabinet dentaire",
      adresse: "",
      telephones: [],
      praticiens: [],
      modesPaiement: ["Espèces", "Mobile Money"],
      assurances: [],
      purgeJours: 90,
    });
    await db.templates.bulkAdd(modelesInitiaux({ cabinetId, maintenant: t, genererId }));
    await db.meta.put({ cle: CLE_APPAREIL, valeur: nouveau });
    return nouveau;
  });
  demarrerHorloge(appareil.deviceId);
  await tamponnerAnciens();
  return appareil;
}

/** Donne un horodatage hybride aux enregistrements créés avant la synchronisation (une seule fois). */
async function tamponnerAnciens() {
  await db.transaction("rw", db.cabinets, db.templates, db.devis, async () => {
    for (const table of [db.cabinets, db.templates, db.devis] as Table<{ id: string; hlc?: string }, string>[]) {
      const anciens = await table.filter((r) => !r.hlc).toArray();
      // Une écriture locale : le hook leur attribue un horodatage de cet appareil.
      if (anciens.length > 0) await table.bulkPut(anciens);
    }
  });
}

/** Numéro que recevra le prochain devis finalisé (sans le réserver), pour l'annoncer avant confirmation. */
export async function prochainNumero(): Promise<string> {
  const appareil = await lireAppareil();
  if (!appareil) throw new Error("Appareil non initialisé");
  const annee = new Date().getFullYear();
  return formaterNumero({ annee, lettre: appareil.lettre, compteur: (appareil.compteurs[annee] ?? 0) + 1 });
}

/** Crée un brouillon vide avec le modèle par défaut du cabinet et renvoie son id. */
export async function creerBrouillon(): Promise<string> {
  const appareil = await lireAppareil();
  if (!appareil) throw new Error("Appareil non initialisé");
  const template = await templateParDefaut(appareil.cabinetId);
  if (!template) throw new Error("Aucun modèle disponible");
  const cabinet = await db.cabinets.get(appareil.cabinetId);
  const devis = creerDevis({
    id: genererId(),
    cabinetId: appareil.cabinetId,
    praticienId: cabinet ? praticienParDefaut(cabinet) : undefined,
    deviceId: appareil.deviceId,
    templateId: template.id,
    validiteJours: template.validiteJours,
    maintenant: maintenant(),
  });
  await db.devis.add(devis);
  return devis.id;
}

/** Réserve le prochain numéro de devis de cet appareil pour l'année en cours. */
export async function reserverNumero(): Promise<string> {
  return db.transaction("rw", db.meta, async () => {
    const appareil = await lireAppareil();
    if (!appareil) throw new Error("Appareil non initialisé");
    const annee = new Date().getFullYear();
    const compteur = (appareil.compteurs[annee] ?? 0) + 1;
    await db.meta.put({
      cle: CLE_APPAREIL,
      valeur: { ...appareil, compteurs: { ...appareil.compteurs, [annee]: compteur } },
    });
    return formaterNumero({ annee, lettre: appareil.lettre, compteur });
  });
}

export async function templateParDefaut(cabinetId: string): Promise<Template | undefined> {
  const templates = await db.templates.where("cabinetId").equals(cabinetId).toArray();
  return templates.find((t) => t.parDefaut && !t.deletedAt) ?? templates.find((t) => !t.deletedAt);
}

/* ------------------------------------------------------------------ */
/* Purge                                                              */
/* ------------------------------------------------------------------ */

/**
 * Supprime les devis non modifiés depuis `purgeJours` (90 par défaut),
 * puis efface définitivement ceux supprimés depuis plus de 30 jours.
 */
export async function purger(instant = Date.now()): Promise<{ supprimes: number; effaces: number }> {
  const appareil = await lireAppareil();
  if (!appareil) return { supprimes: 0, effaces: 0 };
  const cabinet = await db.cabinets.get(appareil.cabinetId);
  const horodatage = new Date(instant).toISOString();

  return db.transaction("rw", db.devis, async () => {
    const tous = await db.devis.toArray();
    const { aSupprimer, aEffacer } = selectionnerPurge(tous, cabinet?.purgeJours ?? 90, instant);
    const ids = new Set(aSupprimer);
    await db.devis.bulkPut(
      tous.filter((d) => ids.has(d.id)).map((d) => ({ ...d, deletedAt: horodatage, updatedAt: horodatage })),
    );
    await db.devis.bulkDelete(aEffacer);
    return { supprimes: aSupprimer.length, effaces: aEffacer.length };
  });
}

/* ------------------------------------------------------------------ */
/* Templates                                                          */
/* ------------------------------------------------------------------ */

const rang = (t: Template) => DISPOSITIONS.findIndex((d) => d.disposition === t.disposition);

export async function listerTemplates(cabinetId: string): Promise<Template[]> {
  const templates = await db.templates.where("cabinetId").equals(cabinetId).toArray();
  return templates
    .filter((t) => !t.deletedAt)
    .toSorted((a, b) => rang(a) - rang(b) || a.id.localeCompare(b.id));
}

/** Crée un template à partir d'un autre (mêmes réglages, nouveau nom). */
export async function dupliquerTemplate(source: Template, nom = `${source.nom} (copie)`): Promise<Template> {
  const copie: Template = { ...source, id: genererId(), nom, parDefaut: false, updatedAt: maintenant() };
  await db.templates.add(copie);
  return copie;
}

export async function definirTemplateParDefaut(template: Template): Promise<void> {
  await db.transaction("rw", db.templates, async () => {
    const t = maintenant();
    const tous = await db.templates.where("cabinetId").equals(template.cabinetId).toArray();
    await db.templates.bulkPut(
      tous
        .filter((x) => x.parDefaut !== (x.id === template.id))
        .map((x) => ({ ...x, parDefaut: x.id === template.id, updatedAt: t })),
    );
  });
}

/**
 * Supprime un template (suppression logique : les devis finalisés qui l'utilisent
 * gardent leur mise en page). Les brouillons basculent sur le template par défaut.
 */
export async function supprimerTemplate(template: Template): Promise<{ ok: boolean; raison?: string }> {
  if (template.parDefaut) return { ok: false, raison: "Le modèle par défaut ne peut pas être supprimé." };
  return db.transaction("rw", db.templates, db.devis, async () => {
    const restants = (await listerTemplates(template.cabinetId)).filter((t) => t.id !== template.id);
    const parDefaut = restants.find((t) => t.parDefaut) ?? restants[0];
    if (!parDefaut) return { ok: false, raison: "Il faut garder au moins un modèle." };
    const t = maintenant();
    await db.templates.put({ ...template, deletedAt: t, updatedAt: t });
    const brouillons = await db.devis
      .filter((d) => d.templateId === template.id && d.statut === "brouillon" && !d.deletedAt)
      .toArray();
    await db.devis.bulkPut(brouillons.map((d) => ({ ...d, templateId: parDefaut.id, updatedAt: t })));
    return { ok: true };
  });
}

/* ------------------------------------------------------------------ */
/* Sauvegarde (export / import JSON)                                  */
/* ------------------------------------------------------------------ */

export async function exporterSauvegarde(): Promise<Sauvegarde> {
  const appareil = await lireAppareil();
  const exporteLe = maintenant();
  await db.meta.put({ cle: CLE_DERNIERE_SAUVEGARDE, valeur: exporteLe });
  return {
    format: "dental-quote",
    version: 1,
    exporteLe,
    compteurs: appareil?.compteurs ?? {},
    cabinets: await db.cabinets.toArray(),
    templates: await db.templates.toArray(),
    devis: await db.devis.filter((d) => !d.deletedAt).toArray(),
  };
}

/**
 * Importe une sauvegarde : fusion (la version la plus récente de chaque
 * enregistrement l'emporte), adoption du cabinet sauvegardé par cet appareil
 * et conservation des plus grands compteurs de numérotation.
 */
export async function importerSauvegarde(s: Sauvegarde): Promise<{ devis: number; templates: number }> {
  return db.transaction("rw", [db.cabinets, db.templates, db.devis, db.meta], async () => {
    const cabinets = aEcrire(await db.cabinets.toArray(), s.cabinets);
    const templates = aEcrire(await db.templates.toArray(), s.templates);
    const devis = aEcrire(await db.devis.toArray(), s.devis);
    await db.cabinets.bulkPut(cabinets);
    await db.templates.bulkPut(templates);
    await db.devis.bulkPut(devis);

    // Un cabinet restauré est déjà configuré : pas de présentation de premier lancement.
    await db.meta.put({ cle: CLE_ACCUEIL, valeur: true });
    const appareil = await lireAppareil();
    const cabinetSauvegarde = s.cabinets[0];
    if (appareil) {
      await db.meta.put({
        cle: CLE_APPAREIL,
        valeur: {
          ...appareil,
          cabinetId: cabinetSauvegarde?.id ?? appareil.cabinetId,
          compteurs: fusionnerCompteurs(appareil.compteurs, s.compteurs),
        } satisfies Appareil,
      });
    }
    return { devis: devis.length, templates: templates.length };
  });
}
