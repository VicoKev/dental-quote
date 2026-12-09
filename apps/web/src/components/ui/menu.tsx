import { createContext, type ReactNode, useContext, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const FermerMenu = createContext<() => void>(() => {});

function elementsVisibles(liste: HTMLElement | null): HTMLElement[] {
  return [...(liste?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])].filter(
    (el) => el.offsetParent !== null,
  );
}

/**
 * Menu déroulant accessible (motif « menu button ») : flèches haut/bas,
 * Échap pour fermer, clic à l'extérieur, focus rendu au bouton.
 */
export function Menu({
  libelle,
  declencheur,
  children,
  className,
}: {
  /** Nom accessible du bouton. */
  libelle: string;
  declencheur: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const id = useId();

  // Seuls les éléments visibles reçoivent le focus (certains sont masqués selon la taille d'écran).
  const elements = () => elementsVisibles(liste.current);

  function fermer(rendreFocus = true) {
    setOuvert(false);
    if (rendreFocus) bouton.current?.focus();
  }

  useEffect(() => {
    if (!ouvert) return;
    elementsVisibles(liste.current)[0]?.focus();
    const exterieur = (e: PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuvert(false);
    };
    // Échap ferme le menu même si le focus est ailleurs.
    const echap = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOuvert(false);
      bouton.current?.focus();
    };
    document.addEventListener("pointerdown", exterieur);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", exterieur);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  function clavier(e: React.KeyboardEvent) {
    const items = elements();
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") items[(i + 1) % items.length]?.focus();
    else if (e.key === "ArrowUp") items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === "Home") items[0]?.focus();
    else if (e.key === "End") items.at(-1)?.focus();
    else if (e.key === "Tab") return fermer(false);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={racine} className="relative">
      <button
        ref={bouton}
        type="button"
        aria-label={libelle}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={ouvert ? id : undefined}
        onClick={() => setOuvert((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOuvert(true);
          }
        }}
        className="inline-flex size-10 items-center justify-center rounded-md transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-expanded:bg-muted [&_svg]:size-4"
      >
        {declencheur}
      </button>
      {ouvert ? (
        <div
          ref={liste}
          id={id}
          role="menu"
          aria-label={libelle}
          onKeyDown={clavier}
          className={cn(
            "absolute top-full right-0 z-40 mt-1 min-w-60 rounded-lg border bg-card p-1 shadow-xl",
            "origin-top-right transition-[opacity,scale] duration-100 starting:scale-95 starting:opacity-0 motion-reduce:transition-none",
            className,
          )}
        >
          <FermerMenu.Provider value={() => fermer(false)}>{children}</FermerMenu.Provider>
        </div>
      ) : null}
    </div>
  );
}

export function ElementMenu({
  onSelect,
  icone,
  children,
  description,
  destructif,
  disabled,
  className,
}: {
  className?: string;
  onSelect: () => void;
  icone?: ReactNode;
  children: ReactNode;
  description?: string;
  destructif?: boolean;
  disabled?: boolean;
}) {
  const fermer = useContext(FermerMenu);
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={disabled}
      onClick={() => {
        fermer();
        onSelect();
      }}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm outline-none transition-colors",
        "focus:bg-muted hover:bg-muted disabled:pointer-events-none disabled:opacity-50 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0",
        destructif ? "text-destructive" : "",
        className,
      )}
    >
      {icone}
      <span>
        <span className="block font-medium">{children}</span>
        {description ? <span className="block text-xs text-muted-foreground">{description}</span> : null}
      </span>
    </button>
  );
}

export function SeparateurMenu() {
  return <div role="separator" className="my-1 h-px bg-border" />;
}
