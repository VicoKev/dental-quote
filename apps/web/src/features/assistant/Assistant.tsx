import { type Cabinet, type Devis, etatPourIA } from "@dental-quote/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Check, CornerDownLeft, Keyboard, Loader2, Mic, Sparkles, Square, Undo2, WifiOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notifier } from "@/components/notifications";
import { lireCodeAssistant, listerTemplates } from "@/db";
import { useEditeur } from "@/features/editor/store";
import { useEnLigne } from "@/lib/useEnLigne";
import { cn } from "@/lib/utils";
import { ErreurAssistant, interrogerAssistant } from "./client";
import { useDisponibiliteIA } from "./service";
import { preparerReponse, recapituler } from "./traitement";
import { DUREE_MAX_S, micDisponible, useEnregistreur } from "./useEnregistreur";

type Resultat = {
  transcription: string;
  message: string;
  modifications: string[];
  refusees: string[];
  question?: string;
  /** Devis juste après application : « Annuler » n'est proposé que s'il n'a pas changé depuis. */
  apres: Devis | null;
};

type Phase =
  | { nom: "repos" }
  | { nom: "envoi"; controleur: AbortController }
  | { nom: "resultat"; resultat: Resultat }
  | { nom: "erreur"; message: string };

const EXEMPLE = "« Extraction de la 36 à 25 000 francs »";

const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Assistant IA : le praticien dicte (ou écrit) ce qu'il veut, l'assistant modifie le devis.
 * Les modifications forment une seule étape d'annulation et sont récapitulées en clair.
 */
export function Assistant({ devis, cabinet }: { devis: Devis; cabinet: Cabinet }) {
  const enLigne = useEnLigne();
  const disponibilite = useDisponibiliteIA(enLigne);
  const templates = useLiveQuery(() => listerTemplates(devis.cabinetId), [devis.cabinetId]) ?? [];
  const appliquerLot = useEditeur((s) => s.appliquerLot);
  const annuler = useEditeur((s) => s.annuler);
  const devisCourant = useEditeur((s) => s.devis);

  const [phase, setPhase] = useState<Phase>({ nom: "repos" });
  const [ecrire, setEcrire] = useState(false);
  const [texte, setTexte] = useState("");
  const champTexte = useRef<HTMLInputElement>(null);
  // Contexte du devis au moment de l'envoi : les références L1, M1… sont résolues avec lui.
  const contexte = useRef({ devis, cabinet, templates });
  useEffect(() => {
    contexte.current = { devis, cabinet, templates };
  });

  const questionEnCours = phase.nom === "resultat" ? phase.resultat.question : undefined;

  async function envoyer(entree: { texte?: string; audio?: Blob }) {
    const { devis: d, cabinet: c, templates: t } = contexte.current;
    const { etat, correspondances } = etatPourIA(d, c, t);
    const controleur = new AbortController();
    setPhase({ nom: "envoi", controleur });
    try {
      const reponse = await interrogerAssistant({
        ...entree,
        etat,
        question: questionEnCours,
        code: await lireCodeAssistant(),
        signal: controleur.signal,
      });
      const preparee = preparerReponse(reponse, correspondances);
      const lot = appliquerLot(preparee.actions);
      const nomsModeles = Object.fromEntries(t.map((m) => [m.id, m.nom]));
      const refusees = [...preparee.rejetees.map((r) => r.erreur), ...lot.refusees.map((r) => r.erreur)];
      setPhase({
        nom: "resultat",
        resultat: {
          transcription: reponse.transcription || entree.texte || "",
          message: reponse.message,
          modifications: recapituler(lot.appliquees, nomsModeles),
          refusees,
          question: preparee.questions[0],
          apres: lot.appliquees.length > 0 ? useEditeur.getState().devis : null,
        },
      });
      setTexte("");
    } catch (e) {
      if (e instanceof ErreurAssistant && e.code === "annule") return setPhase({ nom: "repos" });
      setPhase({ nom: "erreur", message: e instanceof ErreurAssistant ? e.message : "Erreur inattendue de l'assistant." });
    }
  }

  const micro = useEnregistreur(
    (audio) => void envoyer({ audio }),
    (message) => setPhase({ nom: "erreur", message }),
  );

  if (disponibilite.statut === "chargement" || disponibilite.statut === "absent") return null;

  const horsLigne = !enLigne || disponibilite.statut === "inconnu";
  const enregistrement = micro.etat === "enregistrement";
  const occupe = phase.nom === "envoi" || micro.etat !== "inactif";
  const simulation = disponibilite.statut === "pret" && disponibilite.simulation;
  const peutAnnuler = phase.nom === "resultat" && !!phase.resultat.apres && phase.resultat.apres === devisCourant;

  function annulerModifications() {
    annuler();
    setPhase({ nom: "repos" });
    notifier("Modifications de l'assistant annulées.");
  }

  function soumettreTexte(e: React.FormEvent) {
    e.preventDefault();
    if (texte.trim() && !occupe) void envoyer({ texte });
  }

  return (
    <section aria-labelledby="titre-assistant" className="rounded-lg border border-primary/25 bg-primary/[0.04] p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
          <h2 id="titre-assistant" className="text-sm font-semibold">
            Assistant
          </h2>
          {simulation ? (
            <span
              className="rounded-full border px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              title="Le serveur n'a pas de clé d'IA : réponses simulées pour la démonstration."
            >
              Démo
            </span>
          ) : null}
        </div>
        {!enregistrement && phase.nom !== "envoi" ? (
          <div className="flex gap-2">
            <Button
              variant={ecrire ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={ecrire}
              disabled={horsLigne || occupe}
              onClick={() => {
                setEcrire((v) => !v);
                requestAnimationFrame(() => champTexte.current?.focus());
              }}
            >
              <Keyboard /> Écrire
            </Button>
            {micDisponible() ? (
              <Button size="sm" disabled={horsLigne || occupe} onClick={() => void micro.demarrer()}>
                {micro.etat === "autorisation" || micro.etat === "conversion" ? <Loader2 className="animate-spin" /> : <Mic />}
                {questionEnCours ? "Répondre" : "Dicter"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div aria-live="polite" className="text-sm">
        {horsLigne ? (
          <p className="mt-2 flex items-center gap-2 text-muted-foreground">
            <WifiOff className="size-4 shrink-0" /> Hors ligne : l'assistant a besoin d'Internet. La saisie manuelle fonctionne.
          </p>
        ) : null}

        {!horsLigne && phase.nom === "repos" && !enregistrement ? (
          <p className="mt-1 text-muted-foreground">
            Dictez les actes et leurs prix, par exemple {EXEMPLE}. Le devis se remplit tout seul.
          </p>
        ) : null}

        {enregistrement ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="relative flex size-3 shrink-0" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive/60" />
              <span className="relative inline-flex size-3 rounded-full bg-destructive" />
            </span>
            <span className="font-medium tabular-nums">
              Écoute… {minutes(micro.duree)} <span className="text-muted-foreground">/ {minutes(DUREE_MAX_S)}</span>
            </span>
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span className="block h-full bg-primary transition-[width] duration-100" style={{ width: `${micro.niveau * 100}%` }} />
            </span>
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" size="sm" onClick={micro.abandonner}>
                Annuler
              </Button>
              <Button size="sm" onClick={micro.arreter}>
                <Square className="fill-current" /> Terminer
              </Button>
            </div>
          </div>
        ) : null}

        {micro.etat === "conversion" || phase.nom === "envoi" ? (
          <div className="mt-3 flex items-center gap-3">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
            <span>{micro.etat === "conversion" ? "Préparation de l'enregistrement…" : "L'assistant analyse votre demande…"}</span>
            {phase.nom === "envoi" ? (
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => phase.controleur.abort()}>
                Annuler
              </Button>
            ) : null}
          </div>
        ) : null}

        {phase.nom === "erreur" ? (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="flex-1">{phase.message}</p>
            <Button variant="ghost" size="icon" className="-m-2 size-8" aria-label="Fermer le message" onClick={() => setPhase({ nom: "repos" })}>
              <X />
            </Button>
          </div>
        ) : null}

        {phase.nom === "resultat" ? <Recapitulatif resultat={phase.resultat} /> : null}
      </div>

      {phase.nom === "resultat" ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {peutAnnuler ? (
            <Button variant="outline" size="sm" onClick={annulerModifications}>
              <Undo2 /> Annuler ces modifications
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => setPhase({ nom: "repos" })}>
            Fermer
          </Button>
        </div>
      ) : null}

      {ecrire && !horsLigne ? (
        <form onSubmit={soumettreTexte} className="mt-3 flex gap-2">
          <Input
            ref={champTexte}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            maxLength={1000}
            disabled={occupe}
            aria-label={questionEnCours ? "Votre réponse à l'assistant" : "Consigne pour l'assistant"}
            placeholder={questionEnCours ? "Votre réponse…" : "Ex. : composite sur la 11 et la 21 à 20 000 chacune"}
            enterKeyHint="send"
          />
          <Button type="submit" variant="outline" disabled={occupe || !texte.trim()} aria-label="Envoyer à l'assistant">
            <CornerDownLeft />
          </Button>
        </form>
      ) : null}
    </section>
  );
}

function Recapitulatif({ resultat }: { resultat: Resultat }) {
  const rien = resultat.modifications.length === 0 && !resultat.question;
  return (
    <div className="mt-3 space-y-3">
      {resultat.transcription ? (
        <p className="text-muted-foreground">
          Vous avez dit : <span className="text-foreground italic">{`«\u00a0${resultat.transcription}\u00a0»`}</span>
        </p>
      ) : null}
      {resultat.modifications.length > 0 ? (
        <ul className="space-y-1" aria-label="Modifications appliquées">
          {resultat.modifications.map((m, i) => (
            <li key={i} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {resultat.question ? (
        <p className="rounded-md border bg-card p-3 font-medium">
          <span className="sr-only">Question de l'assistant : </span>
          {resultat.question}
        </p>
      ) : null}
      {resultat.refusees.length > 0 ? (
        <div className="flex items-start gap-2 text-muted-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          <p>
            {resultat.refusees.length === 1 ? "Une instruction n'a pas été appliquée" : `${resultat.refusees.length} instructions n'ont pas été appliquées`}{" "}
            ({resultat.refusees.join(" ; ")}). Vérifiez le devis.
          </p>
        </div>
      ) : null}
      {rien ? (
        <p className={cn("text-muted-foreground", resultat.refusees.length > 0 && "sr-only")}>
          {resultat.message || "Rien à modifier dans cette demande. Reformulez, par exemple " + EXEMPLE + "."}
        </p>
      ) : null}
    </div>
  );
}
