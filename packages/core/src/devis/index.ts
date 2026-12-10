import type { Cabinet } from "../schemas/cabinet";
import type { Devis } from "../schemas/devis";
import type { Template } from "../schemas/template";

export function creerDevis(p: {
  id: string;
  cabinetId: string;
  deviceId: string;
  templateId: string;
  validiteJours: number;
  maintenant: string;
  praticienId?: string;
}): Devis {
  return {
    id: p.id,
    cabinetId: p.cabinetId,
    updatedAt: p.maintenant,
    deviceId: p.deviceId,
    templateId: p.templateId,
    statut: "brouillon",
    creeLe: p.maintenant,
    validiteJours: p.validiteJours,
    patient: { nom: "" },
    lignes: [],
    ...(p.praticienId ? { praticienId: p.praticienId } : {}),
  };
}

/** Praticien proposé par défaut : le seul du cabinet, s'il n'y en a qu'un (cas du praticien seul). */
export function praticienParDefaut(cabinet: Pick<Cabinet, "praticiens">): string | undefined {
  const nommes = cabinet.praticiens.filter((p) => p.nom.trim());
  return nommes.length === 1 ? nommes[0]!.id : undefined;
}

/** Liste les problèmes qui empêchent de finaliser le devis (vide = finalisable). */
export function verifierFinalisable(devis: Devis): string[] {
  const problemes: string[] = [];
  if (devis.statut === "finalise") problemes.push("Le devis est déjà finalisé.");
  if (!devis.patient.nom.trim()) problemes.push("Le nom du patient est requis.");
  if (devis.lignes.length === 0) problemes.push("Le devis doit contenir au moins un acte.");
  if (devis.assurance && !devis.assurance.nom.trim()) problemes.push("Indiquez le nom de l'assurance.");
  devis.lignes.forEach((l, i) => {
    if (!l.designation.trim()) problemes.push(`La ligne ${i + 1} n'a pas de désignation.`);
  });
  return problemes;
}

export function finaliserDevis(
  devis: Devis,
  p: { numero: string; maintenant: string; template: Template; cabinet: Cabinet },
): { ok: true; devis: Devis } | { ok: false; problemes: string[] } {
  const problemes = verifierFinalisable(devis);
  if (problemes.length > 0) return { ok: false, problemes };
  return {
    ok: true,
    devis: {
      ...devis,
      statut: "finalise",
      numero: p.numero,
      finaliseLe: p.maintenant,
      templateId: p.template.id,
      // Instantané du cabinet : seul le praticien du devis y figure (sa signature, pas celles des autres).
      fige: {
        template: { ...p.template },
        cabinet: { ...p.cabinet, praticiens: p.cabinet.praticiens.filter((x) => x.id === devis.praticienId) },
      },
    },
  };
}

/** Copie un devis en nouveau brouillon (nouvel id, nouvelles lignes, sans numéro). */
export function dupliquerDevis(
  devis: Devis,
  p: { id: string; deviceId: string; maintenant: string; genererId: () => string },
): Devis {
  const { numero: _n, finaliseLe: _f, deletedAt: _d, fige: _g, ...base } = devis;
  return {
    ...base,
    id: p.id,
    deviceId: p.deviceId,
    statut: "brouillon",
    creeLe: p.maintenant,
    updatedAt: p.maintenant,
    patient: { ...devis.patient },
    lignes: devis.lignes.map((l) => ({ ...l, id: p.genererId(), dents: [...l.dents] })),
  };
}
