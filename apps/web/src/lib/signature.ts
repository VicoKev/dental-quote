/**
 * Signature manuscrite : tracé à l'écran ou photo d'une signature sur papier.
 * Le résultat est toujours un PNG transparent, recadré au plus près de l'encre
 * et de taille bornée, pour un rendu net sur le PDF et un poids raisonnable.
 */

/** Taille maximale de l'image produite : une signature est allongée, un cachet plutôt carré. */
export type FormatEncre = { largeur: number; hauteur: number; nom: "signature" | "cachet" };
export const FORMAT_SIGNATURE: FormatEncre = { largeur: 600, hauteur: 220, nom: "signature" };
export const FORMAT_CACHET: FormatEncre = { largeur: 420, hauteur: 420, nom: "cachet" };
const MARGE_PX = 8;

export class ErreurSignature extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurSignature";
  }
}

export type Boite = { x: number; y: number; largeur: number; hauteur: number };

/** Plus petit rectangle contenant tous les pixels visibles (alpha au-dessus du seuil). */
export function boiteEncre(rgba: Uint8ClampedArray, largeur: number, hauteur: number, alphaMin = 16): Boite | null {
  let x0 = largeur;
  let y0 = hauteur;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      if (rgba[(y * largeur + x) * 4 + 3]! >= alphaMin) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, largeur: x1 - x0 + 1, hauteur: y1 - y0 + 1 };
}

/**
 * Seuil d'Otsu : sépare au mieux deux populations (encre sombre / papier clair) d'un
 * histogramme de luminance. Renvoie le milieu entre les deux moyennes, plus robuste
 * que la borne de classe quand l'encre est très minoritaire.
 */
export function seuilOtsu(histogramme: ArrayLike<number>): number {
  let total = 0;
  let somme = 0;
  for (let i = 0; i < 256; i++) {
    total += histogramme[i]!;
    somme += i * histogramme[i]!;
  }
  let poidsSombre = 0;
  let sommeSombre = 0;
  let meilleur = -1;
  let seuil = 127;
  for (let i = 0; i < 256; i++) {
    poidsSombre += histogramme[i]!;
    if (poidsSombre === 0) continue;
    const poidsClair = total - poidsSombre;
    if (poidsClair === 0) break;
    sommeSombre += i * histogramme[i]!;
    const moyenneSombre = sommeSombre / poidsSombre;
    const moyenneClair = (somme - sommeSombre) / poidsClair;
    const variance = poidsSombre * poidsClair * (moyenneSombre - moyenneClair) ** 2;
    if (variance > meilleur) {
      meilleur = variance;
      seuil = (moyenneSombre + moyenneClair) / 2;
    }
  }
  return seuil;
}

/**
 * Photo d'une signature sur papier → encre seule sur fond transparent (modifie le tableau).
 * Les pixels plus sombres que le seuil gardent leur couleur, avec une opacité
 * proportionnelle à leur noirceur : les bords du trait restent doux.
 * Renvoie la part de pixels gardés comme encre (0 à 1).
 */
export function detourerEncre(rgba: Uint8ClampedArray): number {
  const n = rgba.length / 4;
  const luminances = new Uint8Array(n);
  const histogramme = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const l = Math.round(0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!);
    luminances[i] = l;
    histogramme[l]!++;
  }
  // Marge sous le seuil : les ombres légères du papier ne deviennent pas de l'encre.
  const seuil = Math.min(seuilOtsu(histogramme), 200) * 0.92;
  let encre = 0;
  for (let i = 0; i < n; i++) {
    const l = luminances[i]!;
    if (l >= seuil) {
      rgba[i * 4 + 3] = 0;
      continue;
    }
    encre++;
    rgba[i * 4 + 3] = Math.round(Math.min(1, (seuil - l) / (seuil * 0.6)) * 255);
  }
  return n === 0 ? 0 : encre / n;
}

/** Recadre un canvas sur son encre, le réduit si besoin et l'exporte en PNG (null : rien de tracé). */
export function exporterSignature(source: HTMLCanvasElement, format: FormatEncre = FORMAT_SIGNATURE): string | null {
  const ctx = source.getContext("2d");
  if (!ctx) return null;
  const { data } = ctx.getImageData(0, 0, source.width, source.height);
  const boite = boiteEncre(data, source.width, source.height);
  if (!boite) return null;
  const echelle = Math.min(1, (format.largeur - 2 * MARGE_PX) / boite.largeur, (format.hauteur - 2 * MARGE_PX) / boite.hauteur);
  const sortie = document.createElement("canvas");
  sortie.width = Math.max(1, Math.round(boite.largeur * echelle) + 2 * MARGE_PX);
  sortie.height = Math.max(1, Math.round(boite.hauteur * echelle) + 2 * MARGE_PX);
  const c = sortie.getContext("2d");
  if (!c) return null;
  c.imageSmoothingQuality = "high";
  c.drawImage(source, boite.x, boite.y, boite.largeur, boite.hauteur, MARGE_PX, MARGE_PX, sortie.width - 2 * MARGE_PX, sortie.height - 2 * MARGE_PX);
  return sortie.toDataURL("image/png");
}

/**
 * Photo ou scan d'une signature ou d'un cachet → PNG transparent prêt pour le devis.
 * L'encre garde sa couleur (cachet bleu ou violet, signature noire…).
 */
export async function signatureDepuisImage(fichier: File, format: FormatEncre = FORMAT_SIGNATURE): Promise<string> {
  const absente = `Aucun${format.nom === "cachet" ? " cachet détecté" : "e signature détectée"}. Photographiez-l${format.nom === "cachet" ? "e" : "a"} sur une feuille blanche, bien éclairée.`;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(fichier);
  } catch {
    throw new ErreurSignature("Cette image n'a pas pu être lue. Essayez une photo JPG ou PNG.");
  }
  // Réduction préalable : une photo de téléphone n'a pas besoin de ses 12 mégapixels.
  const echelle = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * echelle);
  canvas.height = Math.round(bitmap.height * echelle);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new ErreurSignature("Traitement de l'image impossible sur cet appareil.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const part = detourerEncre(image.data);
  // Trop d'« encre » : ce n'est pas une encre sur fond clair (photo sombre, papier coloré…).
  if (part < 0.0005) throw new ErreurSignature(absente);
  if (part > 0.45) throw new ErreurSignature(`Le fond est trop sombre ou chargé. Photographiez l${format.nom === "cachet" ? "e cachet" : "a signature"} sur une feuille blanche, bien éclairée.`);
  ctx.putImageData(image, 0, 0);

  const png = exporterSignature(canvas, format);
  if (!png) throw new ErreurSignature(absente);
  return png;
}
