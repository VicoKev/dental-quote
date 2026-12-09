import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { Dialogue } from "@/components/ui/dialogue";

type Demande = {
  titre: string;
  message: string;
  libelleConfirmer: string;
  destructif?: boolean;
  resoudre: (ok: boolean) => void;
};

const useConfirmation = create<{ demande: Demande | null }>(() => ({ demande: null }));

/** Demande une confirmation dans une fenêtre intégrée à l'appli (remplace window.confirm). */
export function confirmer(options: Omit<Demande, "resoudre">): Promise<boolean> {
  useConfirmation.getState().demande?.resoudre(false);
  return new Promise((resoudre) => useConfirmation.setState({ demande: { ...options, resoudre } }));
}

function repondre(ok: boolean) {
  const { demande } = useConfirmation.getState();
  useConfirmation.setState({ demande: null });
  demande?.resoudre(ok);
}

/** À monter une seule fois, à la racine de l'appli. */
export function HoteConfirmation() {
  const demande = useConfirmation((s) => s.demande);
  return (
    <Dialogue ouvert={!!demande} onFermer={() => repondre(false)} titre={demande?.titre ?? ""} description={demande?.message}>
      <div className="flex flex-col-reverse gap-2 p-5 pt-6 sm:flex-row sm:justify-end">
        {/* Le focus initial va sur « Annuler » : une action destructive ne part pas sur un simple Entrée. */}
        <Button variant="outline" autoFocus onClick={() => repondre(false)}>
          Annuler
        </Button>
        <Button variant={demande?.destructif ? "destructive" : "default"} onClick={() => repondre(true)}>
          {demande?.libelleConfirmer}
        </Button>
      </div>
    </Dialogue>
  );
}
