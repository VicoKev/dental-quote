import { X } from "lucide-react";
import { useEffect } from "react";
import { create } from "zustand";
import { cn } from "@/lib/utils";

type Notification = {
  id: number;
  message: string;
  action?: { libelle: string; onClick: () => void };
  duree: number;
};

const useNotifications = create<{ liste: Notification[] }>(() => ({ liste: [] }));
let prochainId = 0;

function retirer(id: number) {
  useNotifications.setState((s) => ({ liste: s.liste.filter((n) => n.id !== id) }));
}

/** Affiche un message éphémère, avec une action facultative (ex. « Annuler »). */
export function notifier(message: string, options: { action?: Notification["action"]; duree?: number } = {}) {
  const n: Notification = { id: ++prochainId, message, action: options.action, duree: options.duree ?? 6000 };
  // Trois au plus à l'écran : les plus anciennes laissent la place.
  useNotifications.setState((s) => ({ liste: [...s.liste.slice(-2), n] }));
  return n.id;
}

function Element({ n }: { n: Notification }) {
  useEffect(() => {
    const minuterie = setTimeout(() => retirer(n.id), n.duree);
    return () => clearTimeout(minuterie);
  }, [n.id, n.duree]);

  return (
    <li
      className={cn(
        "pointer-events-auto flex items-center gap-3 rounded-lg bg-foreground py-2 pr-2 pl-4 text-sm text-background shadow-lg",
        "transition-[opacity,translate] duration-200 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none",
      )}
    >
      <span className="mr-auto">{n.message}</span>
      {n.action ? (
        <button
          type="button"
          className="rounded-md px-2.5 py-1.5 font-semibold text-background underline-offset-4 hover:bg-background/15 focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:outline-none"
          onClick={() => {
            n.action?.onClick();
            retirer(n.id);
          }}
        >
          {n.action.libelle}
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Fermer la notification"
        className="rounded-md p-1.5 opacity-70 hover:bg-background/15 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:outline-none"
        onClick={() => retirer(n.id)}
      >
        <X className="size-4" />
      </button>
    </li>
  );
}

/** Zone d'affichage des notifications, à monter une seule fois à la racine. */
export function HoteNotifications() {
  const liste = useNotifications((s) => s.liste);
  return (
    <ol
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 mx-auto flex w-full max-w-md flex-col gap-2 px-4 lg:bottom-6"
    >
      {liste.map((n) => (
        <Element key={n.id} n={n} />
      ))}
    </ol>
  );
}
