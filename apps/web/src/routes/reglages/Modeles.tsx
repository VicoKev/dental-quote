import { devisExemple } from "@dental-quote/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { listerTemplates } from "@/db";
import { GalerieModeles } from "@/features/modeles/GalerieModeles";
import { ReglagesModele } from "@/features/modeles/ReglagesModele";
import { ApercuPdf } from "@/features/preview/ApercuPdf";
import { CadreReglages } from "./Cadre";
import { useCabinetCourant } from "./Cabinet";

export function ReglagesModeles() {
  const cabinet = useCabinetCourant();
  const templates = useLiveQuery(() => (cabinet ? listerTemplates(cabinet.id) : []), [cabinet?.id]);
  const [selectionId, setSelectionId] = useState<string>();

  const template =
    templates?.find((t) => t.id === selectionId) ?? templates?.find((t) => t.parDefaut) ?? templates?.[0];
  const donnees = useMemo(
    () =>
      template && cabinet
        ? { template, cabinet, devis: devisExemple({ cabinetId: cabinet.id, templateId: template.id, maintenant: template.updatedAt }) }
        : null,
    [template, cabinet],
  );

  if (!cabinet || !templates || !template || !donnees) return <p className="p-6 text-muted-foreground">Chargement…</p>;

  return (
    <CadreReglages
      large
      description="Le modèle par défaut sert à chaque nouveau devis. Sélectionnez un modèle pour le modifier : l'aperçu se met à jour en direct."
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-6">
          <GalerieModeles
            templates={templates}
            cabinet={cabinet}
            choisiId={template.id}
            onChoisir={(t) => setSelectionId(t.id)}
            action={{ libelle: "Modifier ce modèle", onClick: (t) => setSelectionId(t.id) }}
          />
          <ReglagesModele key={template.id} template={template} templates={templates} onSelection={setSelectionId} />
        </div>
        <aside className="hidden lg:block" aria-label="Aperçu du modèle">
          <div className="sticky top-6 space-y-2">
            <p className="text-sm font-medium">Aperçu (devis d'exemple)</p>
            <div className="rounded-xl bg-muted p-3">
              <ApercuPdf donnees={donnees} />
            </div>
          </div>
        </aside>
      </div>
    </CadreReglages>
  );
}
