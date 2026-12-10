import { expect, test } from "@playwright/test";
import { nouveauDevis, ouvrirAppli, ouvrirChoixModele, remplir } from "./outils";

test("changer le modèle d'un devis depuis l'éditeur", async ({ page, isMobile }) => {
  test.skip(isMobile, "Sur mobile, le choix se fait dans la bande au-dessus de l'aperçu (test suivant)");
  await ouvrirAppli(page);
  await nouveauDevis(page);
  const fenetre = await ouvrirChoixModele(page);
  await expect(fenetre.locator("img")).toHaveCount(4, { timeout: 30_000 });
  await page.screenshot({ path: "test-results/choix-modele-ordinateur.png" });
  await fenetre.getByRole("button", { name: /^Épurée/ }).click();
  await expect(fenetre).toBeHidden();
  await expect(page.getByRole("button", { name: "Modèle : Épurée" })).toBeVisible();
});

test("mobile : le modèle se choisit au-dessus de l'aperçu, depuis les options ou le menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Disposition propre au mobile");
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await remplir(page, "Patient Fictif", [["Détartrage", "15000"]]);

  // Rappel visible dans les options du formulaire.
  await page.getByRole("button", { name: /^Modèle : Classique/ }).click();
  const bande = page.getByRole("group", { name: "Modèle du devis" });
  await expect(bande).toBeInViewport();
  await expect(bande.locator("img")).toHaveCount(4, { timeout: 30_000 });
  await expect(bande.getByRole("button", { name: /Classique/ })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: "test-results/choix-modele-mobile.png" });

  // Un toucher suffit : l'aperçu du vrai devis suit, et l'annulation revient en arrière.
  await bande.getByRole("button", { name: /Moderne/ }).click();
  await expect(bande.getByRole("button", { name: /Moderne/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Annuler la dernière modification" }).click();
  await expect(bande.getByRole("button", { name: /Classique/ })).toHaveAttribute("aria-pressed", "true");

  // Même destination depuis le menu « ⋯ ».
  await page.getByRole("radio", { name: "Édition" }).click();
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("menuitem", { name: "Changer de modèle" }).click();
  await expect(bande).toBeInViewport();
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
    const fenetre = await ouvrirChoixModele(page);
    await fenetre.getByRole("button", { name: new RegExp(`^${nom}`) }).click();
    await expect(fenetre).toBeHidden();
    // L'aperçu attend 150 ms avant de se régénérer.
    await page.waitForTimeout(400);
    await expect(page.getByText("Mise à jour…")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByText("Aperçu indisponible")).toHaveCount(0);
    await page.getByLabel("Aperçu du devis").screenshot({ path: `test-results/mise-en-page-${nom}.png` });
  }
});
