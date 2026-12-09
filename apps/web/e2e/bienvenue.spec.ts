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

  // La présentation ne revient pas, mais reste accessible depuis les réglages.
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/reglages/donnees");
  await page.getByRole("link", { name: "Voir la présentation" }).click();
  await expect(page).toHaveURL(/\/bienvenue$/);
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
  await ouvrirAppli(page);
  await page.goto("/reglages");
  await page.getByLabel("Nom du cabinet").fill("Cabinet Réel Privé");
  // Logo de l'utilisateur : un carré rouge (PNG 1×1 agrandi par le PDF).
  const pngRouge = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"][accept*="image"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: pngRouge });
  await expect(page.getByText("Enregistré")).toBeVisible();

  await page.goto("/reglages/donnees");
  await page.getByRole("link", { name: "Voir la présentation" }).click();
  const image = page.getByRole("img", { name: "Exemple de devis produit par l'application" });
  await expect(image).toBeVisible({ timeout: 20_000 });
  await image.screenshot({ path: "test-results/presentation-miniature.png" });
  await expect(page.getByText("Cabinet Réel Privé")).toHaveCount(0);
});
