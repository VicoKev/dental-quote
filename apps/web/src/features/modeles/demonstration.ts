import { type Cabinet, cabinetDemonstration } from "@dental-quote/core";

/**
 * Logo fictif du cabinet de démonstration, dessiné par code (aucune image externe) :
 * une dent stylisée blanche dans un carré arrondi de la couleur du modèle. PNG, accepté par le PDF.
 */
export function logoDemonstration(couleur: string, taille = 256): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = taille;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const u = taille / 100;

  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.roundRect(0, 0, taille, taille, 22 * u);
  ctx.fill();

  // Couronne arrondie, deux racines, échancrure centrale.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(50 * u, 30 * u);
  ctx.bezierCurveTo(42 * u, 22 * u, 24 * u, 20 * u, 22 * u, 38 * u);
  ctx.bezierCurveTo(21 * u, 50 * u, 28 * u, 56 * u, 30 * u, 66 * u);
  ctx.bezierCurveTo(32 * u, 76 * u, 33 * u, 82 * u, 38 * u, 82 * u);
  ctx.bezierCurveTo(43 * u, 82 * u, 43 * u, 70 * u, 46 * u, 62 * u);
  ctx.bezierCurveTo(47.5 * u, 58 * u, 52.5 * u, 58 * u, 54 * u, 62 * u);
  ctx.bezierCurveTo(57 * u, 70 * u, 57 * u, 82 * u, 62 * u, 82 * u);
  ctx.bezierCurveTo(67 * u, 82 * u, 68 * u, 76 * u, 70 * u, 66 * u);
  ctx.bezierCurveTo(72 * u, 56 * u, 79 * u, 50 * u, 78 * u, 38 * u);
  ctx.bezierCurveTo(76 * u, 20 * u, 58 * u, 22 * u, 50 * u, 30 * u);
  ctx.closePath();
  ctx.fill();
  return canvas.toDataURL("image/png");
}

const cache = new Map<string, Cabinet>();

/** Cabinet fictif (stable par couleur, pour le cache des miniatures). */
export function cabinetDeDemonstration(couleur: string): Cabinet {
  let c = cache.get(couleur);
  if (!c) {
    c = cabinetDemonstration({ maintenant: "2026-01-01T00:00:00.000Z", logo: logoDemonstration(couleur) || undefined });
    cache.set(couleur, c);
  }
  return c;
}
