import { ImageUp, PenLine, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { ErreurSignature, signatureDepuisImage } from "@/lib/signature";
import { DialogueSignature } from "./PaveSignature";

/**
 * Signature d'un praticien : tracée à l'écran ou importée (photo sur papier blanc).
 * Elle n'est apposée que sur les devis finalisés.
 */
export function ChampSignature({
  nom,
  actif,
  signature,
  onChange,
}: {
  /** Nom affiché du praticien (titre compris). */
  nom: string;
  /** Faux tant que le nom n'est pas saisi : un praticien sans nom n'est pas enregistré, sa signature serait perdue. */
  actif: boolean;
  signature?: string;
  onChange: (signature: string | undefined) => void;
}) {
  const id = useId();
  const [pave, setPave] = useState(false);
  const [message, setMessage] = useState<{ type: "info" | "erreur"; texte: string } | null>(null);
  const [traitement, setTraitement] = useState(false);
  const pret = actif;

  const bouton =
    "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4";

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          Signature <span className="font-normal text-muted-foreground">(facultatif)</span>
        </p>
        {signature ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Retirer la signature de ${nom}`}
            onClick={() => onChange(undefined)}
          >
            <Trash2 className="size-3.5" /> Retirer
          </button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-[11rem_1fr] sm:items-center">
        <div className="flex h-20 items-center justify-center overflow-hidden rounded-md border bg-white px-3 sm:h-14">
          {signature ? (
            <img src={signature} alt={`Signature de ${nom}`} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground">Aucune signature</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button type="button" className={bouton} disabled={!pret} onClick={() => setPave(true)}>
            <PenLine />
            {signature ? (
              "Signer à nouveau"
            ) : (
              <span>
                Signer<span className="sr-only"> à l'écran</span>
              </span>
            )}
          </button>
          <label htmlFor={id} aria-disabled={!pret || traitement} className={`${bouton} cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-50`}>
            <ImageUp /> {traitement ? "Traitement…" : "Importer"}
            <span className="sr-only"> une photo</span>
            <input
              id={id}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={!pret || traitement}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setTraitement(true);
                try {
                  onChange(await signatureDepuisImage(f));
                  setMessage({ type: "info", texte: "Fond retiré automatiquement. Vérifiez le rendu ci-contre." });
                } catch (err) {
                  setMessage({ type: "erreur", texte: err instanceof ErreurSignature ? err.message : "Cette image n'a pas pu être traitée." });
                } finally {
                  setTraitement(false);
                }
              }}
            />
          </label>
        </div>
      </div>
      <p role="status" className={message?.type === "erreur" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {!pret
          ? "Saisissez d'abord le nom du praticien."
          : (message?.texte ?? "Apposée uniquement sur les devis finalisés. Pour une photo : signature sur feuille blanche, bien éclairée.")}
      </p>
      <DialogueSignature
        ouvert={pave}
        nom={nom}
        onFermer={() => setPave(false)}
        onValider={(png) => {
          onChange(png);
          setPave(false);
          setMessage(null);
        }}
      />
    </div>
  );
}
