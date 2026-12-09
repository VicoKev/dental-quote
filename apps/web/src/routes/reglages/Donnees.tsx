import { Link } from "@tanstack/react-router";
import { Download, KeyRound, Sparkles, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db, ecrireCodeAssistant, exporterSauvegarde, importerSauvegarde, lireCodeAssistant, lireDerniereSauvegarde } from "@/db";
import { ErreurAssistant, lireEtatService } from "@/features/assistant/client";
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
  return (
    <CadreReglages description="Vos devis sont enregistrés sur cet appareil. Sauvegardez-les régulièrement.">
      <SectionSauvegarde />
      <SectionConservation />
      <SectionAssistant />
      <SectionReglages titre="Présentation de l'application" description="Revoir ce que fait l'application et la configuration de départ.">
        <Link
          to="/bienvenue"
          className="inline-flex h-10 w-fit items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Sparkles className="size-4" /> Voir la présentation
        </Link>
      </SectionReglages>
    </CadreReglages>
  );
}

function SectionSauvegarde() {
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
      description="Un fichier qui contient vos devis, modèles et réglages. Pour changer d'appareil ou ne rien perdre en cas de panne."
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

function SectionAssistant() {
  const enregistre = useLiveQuery(() => lireCodeAssistant(), []);
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const valeur = code ?? enregistre ?? "";

  async function verifier(e: React.FormEvent) {
    e.preventDefault();
    await ecrireCodeAssistant(valeur);
    setCode(null);
    try {
      const etat = await lireEtatService();
      if (!etat.disponible) return setMessage({ type: "erreur", texte: "Code enregistré, mais l'assistant n'est pas configuré sur le serveur." });
      // Vérifie le code par une requête minimale (refusée sans dépense si le code est faux).
      const reponse = await fetch("/api/ia/commande", {
        method: "POST",
        headers: { "content-type": "application/json", ...(valeur.trim() ? { "x-code-acces": valeur.trim() } : {}) },
        body: "{}",
      });
      if (reponse.status === 401) return setMessage({ type: "erreur", texte: "Code incorrect." });
      setMessage({
        type: "ok",
        texte: etat.simulation ? "Code enregistré. L'assistant fonctionne en mode démo (pas de clé d'IA sur le serveur)." : "Code enregistré : l'assistant est prêt.",
      });
    } catch (err) {
      setMessage({ type: "erreur", texte: err instanceof ErreurAssistant ? err.message : "Vérification impossible pour le moment." });
    }
  }

  return (
    <SectionReglages
      titre="Assistant IA"
      description="Si l'assistant est protégé par un code (fourni par la personne qui a installé l'application), saisissez-le ici. Il reste sur cet appareil."
    >
      <form onSubmit={verifier} className="flex max-w-md flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="code-assistant">Code d'accès</Label>
          <Input
            id="code-assistant"
            type="password"
            autoComplete="off"
            value={valeur}
            onChange={(e) => {
              setCode(e.target.value);
              setMessage(null);
            }}
          />
        </div>
        <Button type="submit" variant="outline">
          <KeyRound /> Enregistrer et vérifier
        </Button>
      </form>
      {message ? (
        <p role="status" className={message.type === "ok" ? "text-sm text-foreground" : "text-sm text-destructive"}>
          {message.texte}
        </p>
      ) : null}
    </SectionReglages>
  );
}
