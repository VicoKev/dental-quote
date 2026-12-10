import { NOM_CABINET_PAR_DEFAUT } from "@/lib/cabinet";
import type { Cabinet } from "@dental-quote/core";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChampPastilles } from "@/components/ui/champ-pastilles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db, lireAppareil } from "@/db";
import { ChampCachet } from "@/features/cabinet/ChampCachet";
import { ChampLogo } from "@/features/cabinet/ChampLogo";
import { ChampSignature } from "@/features/cabinet/ChampSignature";
import { useEditionCabinet } from "@/features/cabinet/edition";
import { genererId } from "@/lib/ids";
import { CadreReglages, SectionReglages } from "./Cadre";

const MODES_COURANTS = ["Espèces", "MTN MoMo", "Moov Money", "Celtiis Cash", "Virement", "Chèque", "Carte bancaire"];

export function Champ({ id, libelle, aide, children }: { id: string; libelle: string; aide?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{libelle}</Label>
      {children}
      {aide ? <p className="text-xs text-muted-foreground">{aide}</p> : null}
    </div>
  );
}

export function useCabinetCourant() {
  return useLiveQuery(async () => {
    const appareil = await lireAppareil();
    return appareil ? ((await db.cabinets.get(appareil.cabinetId)) ?? null) : null;
  }, []);
}

export function EtatSauvegarde({ etat }: { etat: "enregistre" | "en_attente" }) {
  return (
    <span className="inline-flex items-center gap-1" aria-live="polite">
      {etat === "en_attente" ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
      {etat === "en_attente" ? "Enregistrement…" : "Enregistré"}
    </span>
  );
}

export function ReglagesCabinet() {
  const cabinet = useCabinetCourant();
  if (!cabinet) return <p className="p-6 text-muted-foreground">Chargement…</p>;
  return <FormulaireCabinet initial={cabinet} />;
}

function FormulaireCabinet({ initial }: { initial: Cabinet }) {
  const { cabinet: c, maj, etat } = useEditionCabinet(initial);

  return (
    <CadreReglages description="Ces informations figurent sur tous vos devis. Elles s'enregistrent automatiquement." etat={<EtatSauvegarde etat={etat} />}>
      <SectionReglages titre="Identité" description="L'en-tête de vos devis.">
        <Champ id="nom" libelle="Nom du cabinet">
          <Input id="nom" value={c.nom === NOM_CABINET_PAR_DEFAUT ? "" : c.nom} placeholder="Ex. Cabinet dentaire Le Sourire" onChange={(e) => maj({ nom: e.target.value })} />
        </Champ>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Logo</p>
          <ChampLogo logo={c.logo} onChange={(logo) => maj({ logo })} />
        </div>
        <Champ id="adresse" libelle="Adresse">
          <Textarea id="adresse" rows={2} placeholder="Quartier, rue, ville" value={c.adresse} onChange={(e) => maj({ adresse: e.target.value })} />
        </Champ>
        <Champ id="tel" libelle="Téléphones" aide="Entrée ou virgule pour ajouter un numéro.">
          <ChampPastilles id="tel" type="tel" max={5} placeholder="Ex. 01 97 00 00 00" valeurs={c.telephones} onChange={(telephones) => maj({ telephones })} />
        </Champ>
        <div className="grid gap-4 sm:grid-cols-3">
          <Champ id="email" libelle="E-mail">
            <Input id="email" type="email" placeholder="Ex. contact@cabinet.bj" value={c.email ?? ""} onChange={(e) => maj({ email: e.target.value })} />
          </Champ>
          <Champ id="ifu" libelle="IFU">
            <Input id="ifu" inputMode="numeric" placeholder="13 chiffres" value={c.ifu ?? ""} onChange={(e) => maj({ ifu: e.target.value })} />
          </Champ>
          <Champ id="rccm" libelle="RCCM">
            <Input id="rccm" placeholder="Ex. RB/COT/24 B 12345" value={c.rccm ?? ""} onChange={(e) => maj({ rccm: e.target.value })} />
          </Champ>
        </div>
      </SectionReglages>

      <SectionReglages titre="Praticiens" description="Choisis dans chaque devis : leur nom et leur signature figurent en bas du document.">
        {c.praticiens.map((p, i) => (
          <div key={p.id} className="space-y-3 border-b pb-4 last-of-type:border-b-0 last-of-type:pb-0">
            <div className="grid grid-cols-[5.5rem_1fr_auto] gap-2">
              <Input
                aria-label={`Titre du praticien ${i + 1}`}
                placeholder="Dr"
                value={p.titre ?? ""}
                onChange={(e) => maj({ praticiens: c.praticiens.map((x, j) => (j === i ? { ...x, titre: e.target.value } : x)) })}
              />
              <Input
                aria-label={`Nom du praticien ${i + 1}`}
                placeholder="Nom et prénom"
                value={p.nom}
                onChange={(e) => maj({ praticiens: c.praticiens.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)) })}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Retirer le praticien ${i + 1}`}
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => maj({ praticiens: c.praticiens.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </Button>
            </div>
            <ChampSignature
              nom={[p.titre, p.nom].filter(Boolean).join(" ")}
              actif={p.nom.trim().length > 0}
              signature={p.signature}
              onChange={(signature) => maj({ praticiens: c.praticiens.map((x, j) => (j === i ? { ...x, signature } : x)) })}
            />
          </div>
        ))}
        <Button variant="outline" onClick={() => maj({ praticiens: [...c.praticiens, { id: genererId(), nom: "", titre: "Dr" }] })}>
          <Plus /> Ajouter un praticien
        </Button>
      </SectionReglages>

      <SectionReglages titre="Cachet du cabinet" description="Le tampon du cabinet, apposé avec la signature du praticien.">
        <ChampCachet cachet={c.cachet} onChange={(cachet) => maj({ cachet })} />
      </SectionReglages>

      <SectionReglages titre="Paiement" description="Repris dans la section « Conditions de paiement » des devis.">
        <Champ id="modes" libelle="Modes de paiement acceptés">
          <ChampPastilles id="modes" placeholder="Ex. Espèces" suggestions={MODES_COURANTS} valeurs={c.modesPaiement} onChange={(modesPaiement) => maj({ modesPaiement })} />
        </Champ>
        <Champ id="conditions" libelle="Conditions par défaut">
          <Textarea
            id="conditions"
            placeholder="Ex. acompte de 50 % au début du traitement"
            value={c.conditionsDefaut ?? ""}
            onChange={(e) => maj({ conditionsDefaut: e.target.value })}
          />
        </Champ>
      </SectionReglages>

      <SectionReglages titre="Assurances partenaires" description="Proposées dans l'option « Assurance » d'un devis, avec leur taux de prise en charge.">
        {c.assurances.map((a, i) => (
          <div key={a.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
            <Input
              aria-label={`Nom de l'assurance ${i + 1}`}
              placeholder="Nom de l'assurance"
              value={a.nom}
              onChange={(e) => maj({ assurances: c.assurances.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)) })}
            />
            <div className="flex items-center gap-1.5">
              <Input
                aria-label={`Taux de prise en charge de l'assurance ${i + 1}`}
                inputMode="numeric"
                className="w-16"
                placeholder="0"
                value={a.tauxDefaut || ""}
                onChange={(e) => {
                  const t = Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0);
                  maj({ assurances: c.assurances.map((x, j) => (j === i ? { ...x, tauxDefaut: t } : x)) });
                }}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Retirer l'assurance ${i + 1}`}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={() => maj({ assurances: c.assurances.filter((_, j) => j !== i) })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button variant="outline" onClick={() => maj({ assurances: [...c.assurances, { id: genererId(), nom: "", tauxDefaut: 80 }] })}>
          <Plus /> Ajouter une assurance
        </Button>
      </SectionReglages>
    </CadreReglages>
  );
}
