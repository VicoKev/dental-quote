import { useLiveQuery } from "dexie-react-hooks";
import { CheckCircle2, ExternalLink, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { notifier } from "@/components/notifications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ecrireCleGemini, ecrireCodeAssistant, lireCleGemini, lireCodeAssistant } from "@/db";
import { ErreurAssistant, verifierCleGemini, verifierCodeAssistant } from "@/features/assistant/client";
import { useDisponibiliteIA } from "@/features/assistant/service";
import { useEnLigne } from "@/lib/useEnLigne";
import { cn } from "@/lib/utils";
import { CadreReglages, SectionReglages } from "./Cadre";

const URL_AI_STUDIO = "https://aistudio.google.com/apikey";

/** « AIzaSyB…x9Qk » : assez pour reconnaître sa clé, sans l'afficher. */
function masquer(cle: string): string {
  return cle.length <= 10 ? "••••••" : `${cle.slice(0, 6)}••••••${cle.slice(-4)}`;
}

export function ReglagesAssistant() {
  return (
    <CadreReglages description="L'assistant transforme votre dictée en lignes de devis. Il s'appuie sur Gemini, l'IA de Google, avec la clé de votre cabinet.">
      <SectionCle />
      <SectionCode />
    </CadreReglages>
  );
}

function SectionCle() {
  const enregistree = useLiveQuery(() => lireCleGemini(), []);
  const [modification, setModification] = useState(false);
  if (enregistree === undefined) return null;
  const saisie = !enregistree || modification;

  async function retirer() {
    const ancienne = enregistree!;
    await ecrireCleGemini("");
    notifier("Clé retirée de cet appareil.", { action: { libelle: "Annuler", onClick: () => void ecrireCleGemini(ancienne) } });
  }

  return (
    <SectionReglages
      titre="Clé Gemini du cabinet"
      description="Chaque cabinet utilise sa propre clé, et donc son propre quota : environ 60 dictées par jour avec l'offre gratuite."
    >
      {saisie ? (
        <FormulaireCle
          remplacement={!!enregistree}
          onEnregistree={() => setModification(false)}
          onAnnuler={enregistree ? () => setModification(false) : undefined}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-medium">Clé enregistrée sur cet appareil</p>
              <p className="truncate font-mono text-xs text-muted-foreground" aria-label="Clé masquée">
                {masquer(enregistree)}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setModification(true)}>
              Remplacer
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => void retirer()}>
              Retirer
            </Button>
          </div>
        </div>
      )}

      {enregistree ? (
        <details className="rounded-lg border">
          <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Comment créer une clé Gemini
          </summary>
          <div className="px-3 pb-3">
            <Etapes />
          </div>
        </details>
      ) : (
        <Etapes />
      )}

      <p className="text-sm text-muted-foreground">
        La clé reste sur cet appareil : elle n'est ni synchronisée, ni incluse dans les sauvegardes, ni conservée par notre serveur, qui s'en
        sert seulement le temps de chaque dictée. Sur les autres appareils du cabinet, collez la même clé.
      </p>

      <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/[0.06] p-3 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
        <div className="space-y-1.5">
          <p className="font-medium">Confidentialité des patients</p>
          <p className="text-muted-foreground">
            Avec l'offre gratuite, Google peut conserver les demandes (dictée, nom du patient, actes) pour améliorer ses services, et des
            personnes peuvent les relire. Pour de vrais patients, activez la facturation sur le projet Google de la clé : Google
            n'utilise alors plus vos données, et le coût d'une dictée reste minime.
          </p>
        </div>
      </div>
    </SectionReglages>
  );
}

function Etapes() {
  return (
    <ol className="space-y-2.5 text-sm">
      {[
        <>
          Ouvrez{" "}
          <a
            href={URL_AI_STUDIO}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            Google AI Studio
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(nouvel onglet)</span>
          </a>{" "}
          et connectez-vous avec le compte Google du cabinet.
        </>,
        <>
          Appuyez sur <span className="font-medium">« Create API key »</span> (Créer une clé API), puis acceptez la création du projet
          proposée.
        </>,
        <>
          Copiez la clé affichée (elle commence souvent par <span className="font-mono">AIza</span>) et collez-la ci-dessus.
        </>,
      ].map((contenu, i) => (
        <li key={i} className="flex gap-3">
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums"
          >
            {i + 1}
          </span>
          <span className="pt-0.5">{contenu}</span>
        </li>
      ))}
    </ol>
  );
}

type EtatVerification = { nom: "saisie" } | { nom: "verification" } | { nom: "refusee" } | { nom: "erreur"; message: string };

function FormulaireCle({ remplacement, onEnregistree, onAnnuler }: { remplacement: boolean; onEnregistree: () => void; onAnnuler?: () => void }) {
  const enLigne = useEnLigne();
  const [cle, setCle] = useState("");
  const [etat, setEtat] = useState<EtatVerification>({ nom: "saisie" });
  const propre = cle.trim();

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (!propre || etat.nom === "verification") return;
    setEtat({ nom: "verification" });
    try {
      if (!(await verifierCleGemini(propre))) return setEtat({ nom: "refusee" });
    } catch (err) {
      return setEtat({ nom: "erreur", message: err instanceof ErreurAssistant ? err.message : "Vérification impossible pour le moment." });
    }
    await ecrireCleGemini(propre);
    notifier("Clé vérifiée et enregistrée : l'assistant est prêt.");
    onEnregistree();
  }

  const message =
    etat.nom === "refusee"
      ? "Google refuse cette clé. Vérifiez qu'elle a été copiée en entier, sans espace."
      : etat.nom === "erreur"
        ? etat.message
        : !enLigne
          ? "La vérification de la clé a besoin d'Internet."
          : null;

  return (
    <form onSubmit={valider} className="space-y-2">
      <Label htmlFor="cle-gemini">{remplacement ? "Nouvelle clé Gemini" : "Clé Gemini"}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="cle-gemini"
          type="password"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          placeholder="Collez la clé ici"
          aria-invalid={etat.nom === "refusee"}
          aria-describedby={message ? "aide-cle-gemini" : undefined}
          value={cle}
          onChange={(e) => {
            setCle(e.target.value);
            if (etat.nom !== "verification") setEtat({ nom: "saisie" });
          }}
          className={cn("min-w-0 flex-1 basis-56", cle && "font-mono")}
        />
        <Button type="submit" disabled={!propre || !enLigne || etat.nom === "verification"}>
          {etat.nom === "verification" ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {etat.nom === "verification" ? "Vérification…" : "Vérifier et enregistrer"}
        </Button>
        {onAnnuler ? (
          <Button type="button" variant="ghost" onClick={onAnnuler}>
            Annuler
          </Button>
        ) : null}
      </div>
      {message ? (
        <p id="aide-cle-gemini" role="status" className={etat.nom === "saisie" ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
          {message}
        </p>
      ) : null}
    </form>
  );
}

/** Code d'accès à l'assistant du serveur : utile seulement s'il en exige un (ou si un code est déjà enregistré). */
function SectionCode() {
  const disponibilite = useDisponibiliteIA(useEnLigne());
  const enregistre = useLiveQuery(() => lireCodeAssistant(), []);
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const valeur = code ?? enregistre ?? "";
  const codeRequis = disponibilite.statut === "pret" && disponibilite.codeRequis;
  if (enregistre === undefined || (!codeRequis && !enregistre)) return null;

  async function verifier(e: React.FormEvent) {
    e.preventDefault();
    await ecrireCodeAssistant(valeur);
    setCode(null);
    if (!valeur.trim()) return setMessage({ type: "ok", texte: "Code retiré de cet appareil." });
    try {
      setMessage(
        (await verifierCodeAssistant(valeur))
          ? { type: "ok", texte: "Code enregistré : l'assistant est prêt." }
          : { type: "erreur", texte: "Code incorrect." },
      );
    } catch (err) {
      setMessage({ type: "erreur", texte: err instanceof ErreurAssistant ? err.message : "Vérification impossible pour le moment." });
    }
  }

  return (
    <SectionReglages
      titre="Code d'accès"
      description="Sans clé du cabinet, un code remis par l'administrateur de l'application donne accès à son assistant. Il reste sur cet appareil ; videz le champ pour le retirer."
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
