import { cabinetDemonstration, type Devis, devisExemple, modelesInitiaux } from "@dental-quote/core";
import { pdf, type DocumentProps } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { DevisPdf, type DonneesPdf } from "./DevisPdf";

// PNG 1×1 : suffit pour vérifier que l'image est (ou n'est pas) intégrée au document.
const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const maintenant = "2026-01-01T00:00:00.000Z";

let n = 0;
const [template] = modelesInitiaux({ cabinetId: "demonstration", maintenant, genererId: () => `t${++n}` });
// Cabinet sans logo : la seule image possible du document est la signature.
const cabinet = { ...cabinetDemonstration({ maintenant }), logo: undefined, praticiens: [{ id: "p1", titre: "Dr", nom: "Afi Fictif", signature: SIGNATURE }] };

async function images(devis: Devis): Promise<number> {
  const donnees: DonneesPdf = { devis: { ...devis, praticienId: "p1" }, cabinet, template: template! };
  const element = createElement(DevisPdf, donnees) as unknown as ReactElement<DocumentProps>;
  const octets = Buffer.from(await (await pdf(element).toBlob()).arrayBuffer()).toString("latin1");
  return octets.match(/\/Subtype\s*\/Image/g)?.length ?? 0;
}

describe("signature du praticien sur le PDF", () => {
  const brouillon = devisExemple({ cabinetId: cabinet.id, templateId: template!.id, maintenant });

  it("n'est jamais apposée sur un brouillon", async () => {
    expect(await images(brouillon)).toBe(0);
  });

  it("est apposée sur le devis finalisé", async () => {
    expect(await images({ ...brouillon, statut: "finalise", numero: "2026-A-0001", finaliseLe: maintenant })).toBeGreaterThan(0); // image + masque de transparence
  });
});
