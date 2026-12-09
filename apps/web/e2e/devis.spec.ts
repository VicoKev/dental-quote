import { expect, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli, remplir } from "./outils";

test("créer, finaliser puis télécharger un devis", async ({ page, isMobile }) => {
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  interdireFenetresNatives(page);

  await ouvrirAppli(page);
  await nouveauDevis(page);
  await expect(page.getByText("Enregistré")).toBeVisible();
  await remplir(page, "Mme Adjovi", [["Extraction", "25000"]]);
  await page.getByLabel("Dent(s)").fill("36");
  await expect(page.getByRole("contentinfo")).toContainText("25 000 FCFA");
  if (!isMobile) await expect(page.getByText("Prêt à finaliser")).toBeVisible();

  if (isMobile) await page.getByRole("radio", { name: "Aperçu" }).click();
  await expect(page.getByLabel("Aperçu du devis").locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Aperçu indisponible")).toHaveCount(0);
  await page.screenshot({ path: `test-results/editeur-${isMobile ? "mobile" : "ordinateur"}.png` });
  if (isMobile) await page.getByRole("radio", { name: "Édition" }).click();

  await page.getByRole("button", { name: "Finaliser" }).click();
  const confirmation = page.getByRole("dialog", { name: "Finaliser ce devis ?" });
  await expect(confirmation).toContainText(/DEV-\d{4}-A-0001/);
  await confirmation.getByRole("button", { name: "Finaliser" }).click();

  const succes = page.getByRole("dialog", { name: /Devis DEV-\d{4}-A-0001 finalisé/ });
  await expect(succes).toBeVisible();
  await page.screenshot({ path: `test-results/succes-${isMobile ? "mobile" : "ordinateur"}.png` });
  const telechargement = page.waitForEvent("download");
  await succes.getByRole("button", { name: "Télécharger le PDF" }).click();
  expect((await telechargement).suggestedFilename()).toMatch(/^Devis_DEV-\d{4}-A-0001_Mme_Adjovi\.pdf$/);
  await succes.getByRole("button", { name: "Fermer" }).click();

  await expect(page.getByLabel("Nom", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Finaliser" })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("guide vers ce qui manque avant de finaliser", async ({ page }) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await page.getByRole("button", { name: "Finaliser" }).click();
  const alerte = page.getByRole("alert");
  await expect(alerte).toContainText("Le nom du patient est requis.");
  await expect(alerte).toContainText("au moins un acte");
  await expect(page.getByLabel("Nom", { exact: true })).toBeFocused();
  await page.getByLabel("Nom", { exact: true }).fill("M. Test");
  await expect(alerte).not.toContainText("Le nom du patient est requis.");
});

test("options repliées : remise, assurance, note", async ({ page }) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await remplir(page, "Patient options", [["Détartrage", "20000"]]);
  await expect(page.getByLabel("Valeur de la remise")).toHaveCount(0);

  await page.getByRole("button", { name: "Remise", exact: true }).click();
  await page.getByLabel("Valeur de la remise").fill("10");
  await expect(page.getByRole("contentinfo")).toContainText("18 000 FCFA");

  await page.getByRole("button", { name: "Assurance", exact: true }).click();
  await page.getByLabel("Taux de prise en charge").fill("50");
  await expect(page.getByRole("contentinfo")).toContainText("Reste à charge du patient : 9 000 FCFA");

  // Assurance libre : nom vide avec indication, effaçable entièrement, exigé pour finaliser.
  const nomAssurance = page.getByLabel("Nom de l'assurance");
  await expect(nomAssurance).toHaveValue("");
  await expect(nomAssurance).toHaveAttribute("placeholder", "Nom de l'assurance");
  await nomAssurance.fill("ARC");
  await nomAssurance.press("Backspace");
  await nomAssurance.press("Backspace");
  await nomAssurance.press("Backspace");
  await expect(nomAssurance).toHaveValue("");
  await page.getByRole("button", { name: "Finaliser" }).click();
  await expect(page.getByRole("alert")).toContainText("Indiquez le nom de l'assurance.");
  await expect(nomAssurance).toBeFocused();
  await nomAssurance.fill("ARC");
  await expect(page.getByRole("alert")).toHaveCount(0);

  await page.getByRole("button", { name: "Retirer la remise" }).click();
  await expect(page.getByRole("contentinfo")).toContainText("20 000 FCFA");
  await page.getByRole("button", { name: "Note pour le patient" }).click();
  await expect(page.getByLabel("Note pour le patient")).toBeFocused();
});

test("Entrée sur le prix enchaîne avec l'acte suivant", async ({ page }) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await remplir(page, "Patient clavier", [["Consultation", "5000"]]);
  await page.getByLabel("Prix unitaire (FCFA)").last().press("Enter");
  await expect(page.getByLabel("Désignation")).toHaveCount(2);
  await expect(page.getByLabel("Dent(s)").last()).toBeFocused();
});

test("menu du brouillon et suppression annulable", async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await page.getByLabel("Nom", { exact: true }).fill("Patient à supprimer");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await expect(page.getByRole("menuitem", { name: /Télécharger le brouillon/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer le devis" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /Patient à supprimer/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByRole("link", { name: /Patient à supprimer/ })).toBeVisible();
});

test("filtrer les devis de l'accueil", async ({ page }) => {
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await page.getByLabel("Nom", { exact: true }).fill("Brouillon Un");
  await page.getByRole("button", { name: "Retour aux devis" }).click();
  await page.getByRole("radio", { name: /Finalisés \(0\)/ }).click();
  await expect(page.getByText("Aucun devis ne correspond")).toBeVisible();
  await page.getByRole("radio", { name: /Brouillons \(1\)/ }).click();
  await expect(page.getByRole("link", { name: /Brouillon Un/ })).toBeVisible();
});

test("partager le PDF via la feuille de partage du téléphone", async ({ page }) => {
  // Simule un appareil qui sait partager des fichiers (WhatsApp, e-mail…).
  await page.addInitScript(() => {
    const partages: { nom: string; type: string; taille: number }[] = [];
    Object.assign(window, { partagesTest: partages });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: (d?: ShareData) => !!d?.files?.length });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (d: ShareData) => {
        for (const f of d.files ?? []) partages.push({ nom: f.name, type: f.type, taille: f.size });
      },
    });
  });
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await remplir(page, "M. Partage", [["Consultation", "5000"]]);

  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await expect(page.getByRole("menuitem", { name: /Partager le brouillon/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Finaliser" }).click();
  await page.getByRole("dialog", { name: "Finaliser ce devis ?" }).getByRole("button", { name: "Finaliser" }).click();
  const succes = page.getByRole("dialog", { name: /finalisé/ });
  await succes.getByRole("button", { name: "Partager" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { partagesTest: { nom: string }[] }).partagesTest))
    .toEqual([expect.objectContaining({ nom: expect.stringMatching(/^Devis_DEV-\d{4}-A-0001_M_Partage\.pdf$/), type: "application/pdf" })]);
  await succes.getByRole("button", { name: "Fermer" }).click();

  // Une fois finalisé : « Partager » en premier, « Télécharger » dans le menu.
  await expect(succes).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("button", { name: "Partager" })).toBeVisible();
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Télécharger le PDF" })).toBeVisible();
});
