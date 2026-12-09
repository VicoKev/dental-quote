import { type ReactNode, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Fenêtre modale basée sur l'élément natif <dialog> : piège du focus, touche
 * Échap et retour du focus gérés par le navigateur. Un clic sur le fond ferme.
 */
export function Dialogue({
  ouvert,
  onFermer,
  titre,
  description,
  children,
  className,
  titreMasque,
  onKeyDown,
}: {
  ouvert: boolean;
  onFermer: () => void;
  titre: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Titre lu par les lecteurs d'écran mais non affiché (la fenêtre a son propre en-tête). */
  titreMasque?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDialogElement>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    else if (!ouvert && d.open) d.close();
  }, [ouvert]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titre`}
      aria-describedby={description ? `${id}-desc` : undefined}
      onClose={onFermer}
      onKeyDown={onKeyDown}
      onClick={(e) => e.target === e.currentTarget && onFermer()}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-hidden rounded-xl border bg-card p-0 text-card-foreground shadow-2xl",
        "backdrop:bg-slate-950/50 backdrop:backdrop-blur-[2px]",
        "scale-[0.98] opacity-0 transition-[opacity,scale,display,overlay] transition-discrete duration-150 ease-out",
        "open:scale-100 open:opacity-100 starting:open:scale-[0.98] starting:open:opacity-0",
        "motion-reduce:transition-none",
        className,
      )}
    >
      <h2 id={`${id}-titre`} className={titreMasque ? "sr-only" : "px-5 pt-5 text-lg font-semibold"}>
        {titre}
      </h2>
      {description ? (
        <div id={`${id}-desc`} className={titreMasque ? "sr-only" : "px-5 pt-1.5 text-sm text-muted-foreground"}>
          {description}
        </div>
      ) : null}
      {children}
    </dialog>
  );
}
