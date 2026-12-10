import { expect, type Page, test } from "@playwright/test";
import { interdireFenetresNatives, ouvrirAppli } from "./outils";

/** Fabrique dans le navigateur une « photo » PNG : fond donné, trait sombre éventuel. */
async function photo(page: Page, fond: string, avecTrait: boolean): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([f, trait]) => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 400;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = f as string;
      ctx.fillRect(0, 0, 800, 400);
      if (trait) {
        ctx.strokeStyle = "#1a1a2e";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(150, 260);
        ctx.bezierCurveTo(250, 80, 350, 330, 450, 180);
        ctx.bezierCurveTo(520, 90, 600, 300, 680, 200);
        ctx.stroke();
      }
      return c.toDataURL("image/png").split(",")[1]!;
    },
    [fond, avecTrait] as const,
  );
  return Buffer.from(base64, "base64");
}

test.beforeEach(async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await page.goto("/reglages");
  await page.getByRole("button", { name: "Ajouter un praticien" }).click();
});

test("signer à l'écran : tracé, enregistrement, conservé après rechargement", async ({ page, isMobile }) => {
  // Sans nom, la signature attend (elle serait perdue avec un praticien vide).
  await expect(page.getByRole("button", { name: /^Signer à l'écran/ })).toBeDisabled();
  await page.getByLabel("Nom du praticien 1").fill("Afi Fictif");
  await page.getByRole("button", { name: /^Signer à l'écran/ }).click();

  const fenetre = page.getByRole("dialog", { name: "Signature de Dr Afi Fictif" });
  const enregistrer = fenetre.getByRole("button", { name: "Enregistrer la signature" });
  await expect(enregistrer).toBeDisabled();
  const zone = fenetre.getByRole("img", { name: "Zone de signature" });
  const b = (await zone.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + b.width * (0.2 + i * 0.05), b.y + b.height * (0.6 - Math.sin(i / 2) * 0.25), { steps: 3 });
  await page.mouse.up();
  await expect(enregistrer).toBeEnabled();
  await page.screenshot({ path: `test-results/signature-pave-${isMobile ? "mobile" : "ordinateur"}.png` });

  // « Annuler le dernier trait » revient à une page blanche.
  await fenetre.getByRole("button", { name: "Annuler le dernier trait" }).click();
  await expect(enregistrer).toBeDisabled();
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.4, { steps: 10 });
  await page.mouse.up();
  await enregistrer.click();
  await expect(fenetre).toBeHidden();

  const apercu = page.getByRole("img", { name: "Signature de Dr Afi Fictif" });
  await expect(apercu).toBeVisible();
  await expect(page.getByText("Enregistré")).toBeVisible();
  await page.screenshot({ path: `test-results/signature-reglages-${isMobile ? "mobile" : "ordinateur"}.png` });
  await page.reload();
  await expect(apercu).toBeVisible();
  await expect(page.getByRole("button", { name: /^Signer à nouveau/ })).toBeVisible();

  await page.getByRole("button", { name: "Retirer la signature de Dr Afi Fictif" }).click();
  await expect(apercu).toHaveCount(0);
});

test("importer la photo d'une signature : fond retiré, photo inutilisable refusée", async ({ page }) => {
  await page.getByLabel("Nom du praticien 1").fill("Afi Fictif");
  const champ = page.locator('input[type="file"][accept*="webp"]').last();

  await champ.setInputFiles({ name: "noir.png", mimeType: "image/png", buffer: await photo(page, "#202020", false) });
  await expect(page.getByText(/Aucune signature détectée|fond est trop sombre/)).toBeVisible();

  await champ.setInputFiles({ name: "signature.png", mimeType: "image/png", buffer: await photo(page, "#f4f1ea", true) });
  await expect(page.getByText("Fond retiré automatiquement")).toBeVisible();
  const apercu = page.getByRole("img", { name: "Signature de Dr Afi Fictif" });
  await expect(apercu).toBeVisible();
  // Fond transparent : le coin de l'image produite est vide.
  const coinTransparent = await apercu.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, 1, 1).data[3] === 0;
  });
  expect(coinTransparent).toBe(true);
});
