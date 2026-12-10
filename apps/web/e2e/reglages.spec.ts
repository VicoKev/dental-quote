import { expect, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli } from "./outils";

test("le cabinet s'enregistre tout seul", async ({ page }) => {
  await ouvrirAppli(page);
  await page.getByRole("link", { name: "Réglages" }).click();
  await page.getByLabel("Nom du cabinet").fill("Clinique Fictive");
  await page.getByLabel("Modes de paiement acceptés").fill("Chèque");
  await page.getByLabel("Modes de paiement acceptés").press("Enter");
  await page.getByRole("button", { name: "Retirer Espèces" }).click();
  await page.getByRole("button", { name: "+ Virement" }).click();
  await expect(page.getByText("Enregistré")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
  await expect(page.getByText("Choose File")).toHaveCount(0);
  await page.screenshot({ path: `test-results/reglages-${test.info().project.name}.png`, fullPage: true });

  await page.reload();
  await expect(page.getByLabel("Nom du cabinet")).toHaveValue("Clinique Fictive");
  await expect(page.getByRole("button", { name: "Retirer Chèque" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retirer Virement" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retirer Espèces" })).toHaveCount(0);
});

test("modèles : dupliquer, personnaliser, supprimer", async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await page.goto("/reglages/modeles");
  const galerie = page.getByRole("group", { name: "Modèles de devis" });
  await expect(galerie.locator("[aria-pressed]")).toHaveCount(4);

  await galerie.getByRole("button", { name: /^Moderne/ }).click();
  await page.getByRole("button", { name: "Dupliquer" }).click();
  await expect(galerie.locator("[aria-pressed]")).toHaveCount(5);
  await page.getByLabel("Nom", { exact: true }).fill("Patient assuré");
  await page.getByRole("radio", { name: "Compacte" }).click();
  await expect(galerie.getByRole("button", { name: /^Patient assuré, Compacte/ })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: `test-results/modeles-${test.info().project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: "Supprimer le modèle" }).click();
  const fenetre = page.getByRole("dialog", { name: /Supprimer le modèle « Patient assuré »/ });
  await fenetre.getByRole("button", { name: "Supprimer le modèle" }).click();
  await expect(fenetre).toBeHidden();
  await expect(galerie.locator("[aria-pressed]")).toHaveCount(4);
});

test("exporter puis réimporter une sauvegarde", async ({ page }, testInfo) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await page.getByLabel("Nom", { exact: true }).fill("Patient sauvegardé");
  await page.getByRole("button", { name: "Retour aux devis" }).click();
  await page.goto("/reglages/donnees");
  await expect(page.getByText("Dernière sauvegarde : jamais")).toBeVisible();

  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter une sauvegarde" }).click();
  const fichier = testInfo.outputPath("sauvegarde.json");
  await (await telechargement).saveAs(fichier);
  await expect(page.getByText("Dernière sauvegarde : aujourd'hui")).toBeVisible();

  // Nouvel appareil : base vide.
  await page.evaluate(() => indexedDB.deleteDatabase("dental-quote"));
  await page.goto("/reglages/donnees");
  await page.locator('input[type="file"][accept*="json"]').setInputFiles(fichier);
  await expect(page.getByRole("status")).toContainText("Import terminé");
  await page.goto("/");
  // Cabinet restauré : pas de présentation de premier lancement.
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Patient sauvegardé")).toBeVisible();
});

test.describe("hors ligne", () => {
  test.skip(({ isMobile }) => isMobile, "Un seul passage suffit");

  test("l'appli démarre et génère un devis sans réseau", async ({ page, context }) => {
    await ouvrirAppli(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText("Hors ligne").first()).toBeVisible();
    await nouveauDevis(page);
    await page.getByLabel("Nom", { exact: true }).fill("Patient hors ligne");
    await expect(page.getByLabel("Aperçu du devis").locator("canvas").first()).toBeVisible({ timeout: 20_000 });
    await context.setOffline(false);
  });
});

test("praticien : signalé s'il manque, choisi d'office s'il est seul", async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await expect(page.getByText("Aucun praticien renseigné")).toBeVisible();
  await page.getByRole("link", { name: "Ajouter un praticien" }).click();
  await expect(page).toHaveURL(/\/reglages$/);

  await page.getByRole("button", { name: "Ajouter un praticien" }).click();
  await page.getByLabel("Nom du praticien 1").fill("Afi Fictif");
  await expect(page.getByText("Enregistré")).toBeVisible();

  await page.goto("/");
  await nouveauDevis(page);
  await expect(page.getByLabel("Praticien")).toHaveValue(/.+/);
  await expect(page.getByLabel("Praticien").locator("option:checked")).toHaveText("Dr Afi Fictif");
  await expect(page.getByText("Aucun praticien renseigné")).toHaveCount(0);
});
