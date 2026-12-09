import { expect, test } from "@playwright/test";
import { nouveauDevis, ouvrirAppli, ouvrirChoixModele, remplir } from "./outils";

test("changer le modèle d'un devis depuis l'éditeur", async ({ page, isMobile }) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  const fenetre = await ouvrirChoixModele(page, isMobile);
  await expect(fenetre.locator("img")).toHaveCount(4, { timeout: 30_000 });
  await page.screenshot({ path: `test-results/choix-modele-${isMobile ? "mobile" : "ordinateur"}.png` });
  await fenetre.getByRole("button", { name: /^Épurée/ }).click();
  await expect(fenetre).toBeHidden();
  if (!isMobile) await expect(page.getByRole("button", { name: "Modèle : Épurée" })).toBeVisible();
});

test("prévisualiser un modèle en grand", async ({ page, isMobile }) => {
  await ouvrirAppli(page);
  await page.goto("/reglages/modeles");
  await page.getByRole("button", { name: "Voir le modèle Moderne en grand" }).click();
  const apercu = page.getByRole("dialog", { name: "Aperçu du modèle Moderne" });
  await expect(apercu.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `test-results/apercu-modele-${isMobile ? "mobile" : "ordinateur"}.png` });
  await apercu.getByRole("button", { name: "Modèle suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Aperçu du modèle Épurée" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(apercu).toBeVisible();
  await apercu.getByRole("button", { name: "Modifier ce modèle" }).click();
  await expect(apercu).toBeHidden();
  await expect(page.getByRole("heading", { name: "Modifier « Moderne »" })).toBeVisible();
});

test("chaque mise en page produit un aperçu", async ({ page, isMobile }) => {
  test.skip(isMobile, "Un seul passage suffit");
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await remplir(page, "Mme Exemple", [
    ["Extraction", "15000"],
    ["Détartrage", "25000"],
  ]);
  for (const nom of ["Moderne", "Épurée", "Compacte", "Classique"]) {
    const fenetre = await ouvrirChoixModele(page, false);
    await fenetre.getByRole("button", { name: new RegExp(`^${nom}`) }).click();
    await expect(fenetre).toBeHidden();
    // L'aperçu attend 150 ms avant de se régénérer.
    await page.waitForTimeout(400);
    await expect(page.getByText("Mise à jour…")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByText("Aperçu indisponible")).toHaveCount(0);
    await page.getByLabel("Aperçu du devis").screenshot({ path: `test-results/mise-en-page-${nom}.png` });
  }
});
