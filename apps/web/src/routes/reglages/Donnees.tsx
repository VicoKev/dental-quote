import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db, exporterSauvegarde, importerSauvegarde, lireDerniereSauvegarde } from "@/db";
import { lireSession } from "@/features/sync/session";
import { dateRelative } from "@/lib/dates";
import { maintenant } from "@/lib/ids";
import { lireSauvegarde } from "@/lib/sauvegarde";
import { useLiveQuery } from "dexie-react-hooks";
import { CadreReglages, SectionReglages } from "./Cadre";
import { useCabinetCourant } from "./Cabinet";

function telechargerJson(nom: string, contenu: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ReglagesDonnees() {
  const connecte = useLiveQuery(async () => !!(await lireSession()), []);
  return (
    <CadreReglages
      description={
        connecte
          ? "Vos devis sont sur cet appareil et synchronisés avec le compte du cabinet."
          : "Vos devis sont enregistrés sur cet appareil. Sauvegardez-les régulièrement."
      }
    >
      <SectionSauvegarde connecte={!!connecte} />
      <SectionConservation />
    </CadreReglages>
  );
}

function SectionSauvegarde({ connecte }: { connecte: boolean }) {
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const derniere = useLiveQuery(() => lireDerniereSauvegarde(), []);

  async function exporter() {
    const s = await exporterSauvegarde();
    telechargerJson(`dental-quote-sauvegarde-${s.exporteLe.slice(0, 10)}.json`, s);
    setMessage({ type: "ok", texte: `Sauvegarde exportée (${s.devis.length} devis). Gardez le fichier en lieu sûr (clé USB, Google Drive…).` });
  }

  async function importer(fichier: File) {
    const r = lireSauvegarde(await fichier.text());
    if (!r.ok) return setMessage({ type: "erreur", texte: r.erreur });
    const bilan = await importerSauvegarde(r.sauvegarde);
    setMessage({ type: "ok", texte: `Import terminé : ${bilan.devis} devis et ${bilan.templates} modèle(s) mis à jour.` });
    setTimeout(() => window.location.reload(), 1500);
  }

  return (
    <SectionReglages
      titre="Sauvegarde"
      description={
        connecte
          ? "Un fichier qui contient vos devis, modèles et réglages : une copie de sécurité, indépendante du compte."
          : "Un fichier qui contient vos devis, modèles et réglages. Pour changer d'appareil ou ne rien perdre en cas de panne."
      }
    >
      <p className="text-sm">
        Dernière sauvegarde :{" "}
        <span className="font-medium">{derniere ? dateRelative(derniere) : "jamais"}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={exporter}>
          <Download /> Exporter une sauvegarde
        </Button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium transition-colors hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
          <Upload className="size-4" /> Importer
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importer(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {message ? (
        <p role="status" className={message.type === "erreur" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {message.texte}
        </p>
      ) : null}
    </SectionReglages>
  );
}

function SectionConservation() {
  const cabinet = useCabinetCourant();
  const [saisie, setSaisie] = useState<string>();
  if (!cabinet) return null;
  const valeur = saisie ?? String(cabinet.purgeJours);

  return (
    <SectionReglages
      titre="Conservation"
      description="Les devis non modifiés depuis ce délai sont supprimés automatiquement, pour garder l'appareil léger."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="purge">Supprimer après</Label>
        <Input
          id="purge"
          inputMode="numeric"
          className="w-20"
          value={valeur}
          onChange={(e) => setSaisie(e.target.value.replace(/\D/g, ""))}
          onBlur={async () => {
            const j = Math.min(3650, Math.max(7, Number(valeur) || cabinet.purgeJours));
            setSaisie(undefined);
            if (j !== cabinet.purgeJours) await db.cabinets.put({ ...cabinet, purgeJours: j, updatedAt: maintenant() });
          }}
        />
        <span className="text-sm text-muted-foreground">jours sans modification (minimum 7)</span>
      </div>
    </SectionReglages>
  );
}
