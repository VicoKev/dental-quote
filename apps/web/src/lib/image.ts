/** Redimensionne une image (logo) et la renvoie en data URL compacte. */
export async function compresserImage(fichier: File, tailleMax = 256): Promise<string> {
  const bitmap = await createImageBitmap(fichier);
  const echelle = Math.min(1, tailleMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * echelle);
  canvas.height = Math.round(bitmap.height * echelle);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // PNG pour garder la transparence des logos.
  return canvas.toDataURL("image/png");
}
