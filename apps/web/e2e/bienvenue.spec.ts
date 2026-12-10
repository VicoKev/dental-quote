import { expect, test } from "@playwright/test";
import { interdireFenetresNatives, ouvrirAppli } from "./outils";

test("premier lancement : présentation puis configuration guidée", async ({ page, isMobile }) => {
  interdireFenetresNatives(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/bienvenue$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Des devis dentaires");
  await expect(page.getByRole("heading", { name: "Comment ça marche" })).toBeVisible();
  await page.screenshot({ path: `test-results/bienvenue-${isMobile ? "mobile" : "ordinateur"}.png`, fullPage: true });

  await page.getByRole("button", { name: "Configurer mon cabinet" }).click();
  await expect(page.getByText("Étape 1 sur 3")).toBeVisible();
  await page.getByLabel("Nom du cabinet").fill("Cabinet Le Sourire");
  await page.getByLabel("Téléphones").fill("01 97 00 00 00");
  await page.getByLabel("Téléphones").press("Enter");
  await expect(page.getByRole("button", { name: "Retirer 01 97 00 00 00" })).toBeVisible();
  await page.getByLabel("Adresse").fill("Cotonou, Haie Vive");
  await page.screenshot({ path: `test-results/bienvenue-cabinet-${isMobile ? "mobile" : "ordinateur"}.png`, fullPage: true });
  await page.getByRole("button", { name: "Continuer" }).click();

  await expect(page.getByText("Étape 2 sur 3")).toBeVisible();
  await page.getByLabel("Nom et prénom").fill("Fictif Jean");
  await page.getByRole("button", { name: "Continuer" }).click();

  await expect(page.getByText("Étape 3 sur 3")).toBeVisible();
  await page.getByRole("button", { name: /^Moderne/ }).click();
  await expect(page.getByRole("button", { name: /^Moderne/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Terminer" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Cabinet Le Sourire" })).toBeVisible();
  await expect(page.getByText("Complétez votre cabinet")).toHaveCount(0);

  // La présentation ne revient plus : l'application s'ouvre directement sur les devis.
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/bienvenue");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Nouveau devis" })).toBeVisible();
});

test("« Essayer tout de suite » laisse un rappel pour compléter le cabinet", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer tout de suite" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Complétez votre cabinet")).toBeVisible();
  await expect(page.getByText("Vous n'avez pas encore de devis")).toBeVisible();
  await page.screenshot({ path: `test-results/accueil-vide-${test.info().project.name}.png` });
  await page.getByRole("link", { name: "Compléter" }).click();
  await expect(page).toHaveURL(/\/reglages$/);
});

test("la présentation montre un cabinet fictif, jamais le logo ni le nom de l'utilisateur", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Configurer mon cabinet" }).click();
  await page.getByLabel("Nom du cabinet").fill("Cabinet Réel Privé");
  // Logo de l'utilisateur : un carré rouge (PNG 1×1 agrandi par le PDF).
  const pngRouge = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"][accept*="image"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: pngRouge });
  await expect(page.getByText("Enregistré")).toBeVisible();

  // Retour à la présentation pendant la configuration : l'exemple reste fictif.
  await page.getByRole("button", { name: "Étape précédente" }).click();
  const image = page.getByRole("img", { name: "Exemple de devis produit par l'application" });
  await expect(image).toBeVisible({ timeout: 20_000 });
  await image.screenshot({ path: "test-results/presentation-miniature.png" });
  await expect(page.getByText("Cabinet Réel Privé")).toHaveCount(0);
});

test("les réglages Données ne montrent que ce qui sert au cabinet", async ({ page }) => {
  await ouvrirAppli(page);
  await page.goto("/reglages/donnees");
  await expect(page.getByRole("heading", { name: "Sauvegarde" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conservation" })).toBeVisible();
  // Ni lien vers la présentation, ni code d'assistant quand le serveur n'en demande pas.
  await expect(page.getByText("Présentation de l'application")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Assistant IA" })).toHaveCount(0);
});

test("mobile : aperçu du devis avant les boutons, action principale toujours à portée", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Disposition propre au mobile");
  await page.goto("/");
  const configurer = page.getByRole("button", { name: "Configurer mon cabinet" });
  const apercu = page.getByRole("img", { name: "Exemple de devis produit par l'application" });
  await expect(apercu).toBeVisible({ timeout: 20_000 });
  // Les boutons tiennent dans le premier écran, sous l'aperçu.
  await expect(configurer).toBeInViewport();
  expect((await apercu.boundingBox())!.y).toBeLessThan((await configurer.boundingBox())!.y);
  await page.screenshot({ path: "test-results/bienvenue-haut-mobile.png" });

  // Tant que les boutons du haut sont visibles, la barre du bas reste masquée et hors de l'arbre d'accessibilité.
  await expect(configurer).toHaveCount(1);
  // En défilant, la barre du bas prend le relais.
  await page.getByRole("heading", { name: "Pensé pour le cabinet" }).scrollIntoViewIfNeeded();
  const barre = configurer.last();
  await expect(configurer).toHaveCount(2);
  await expect(configurer.first()).not.toBeInViewport();
  await expect(barre).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(300); // fin de la glissade, pour la capture
  await page.screenshot({ path: "test-results/bienvenue-bas-mobile.png" });
  await barre.click();
  await expect(page.getByText("Étape 1 sur 3")).toBeVisible();
});

test("guide : la présentation se rouvre depuis l'accueil, sans relancer la configuration", async ({ page, isMobile }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await page.getByRole("link", { name: "Guide de l'application" }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Des devis dentaires");
  await expect(page.getByRole("heading", { name: "L'assistant vocal" })).toBeVisible();
  // Pas d'actions de premier lancement dans le guide.
  await expect(page.getByRole("button", { name: "Configurer mon cabinet" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rejoindre le cabinet" })).toHaveCount(0);

  const question = page.getByText("Puis-je modifier un devis finalisé ?");
  await question.click();
  await expect(page.getByText(/dupliquez-le/)).toBeVisible();
  await page.screenshot({ path: `test-results/guide-${isMobile ? "mobile" : "ordinateur"}.png`, fullPage: true });

  await page.getByRole("button", { name: "Retour aux devis" }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/guide");
  await page.getByRole("button", { name: "Nouveau devis" }).first().click();
  await expect(page).toHaveURL(/\/devis\//);
});
