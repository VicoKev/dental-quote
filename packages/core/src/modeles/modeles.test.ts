import { describe, expect, it } from "vitest";
import { Devis } from "../schemas/devis";
import { Template } from "../schemas/template";
import { DISPOSITIONS, devisExemple, infoDisposition, modelesInitiaux } from ".";

const ctx = { cabinetId: "c1", maintenant: "2026-12-07T10:00:00.000Z" };

describe("modèles", () => {
  it("livre un modèle valide par mise en page, un seul par défaut", () => {
    let n = 0;
    const modeles = modelesInitiaux({ ...ctx, genererId: () => `t${++n}` });
    expect(modeles.map((m) => m.disposition)).toEqual(DISPOSITIONS.map((d) => d.disposition));
    expect(modeles.filter((m) => m.parDefaut)).toHaveLength(1);
    for (const m of modeles) expect(Template.safeParse(m).success).toBe(true);
  });

  it("donne « classique » aux modèles enregistrés avant la galerie", () => {
    const [m] = modelesInitiaux({ ...ctx, genererId: () => "t" });
    const { disposition: _, ...ancien } = m!;
    expect(Template.parse(ancien).disposition).toBe("classique");
  });

  it("fournit un devis d'exemple valide", () => {
    expect(Devis.safeParse(devisExemple({ ...ctx, templateId: "t" })).success).toBe(true);
    expect(infoDisposition("epuree").nom).toBe("Épurée");
  });
});
