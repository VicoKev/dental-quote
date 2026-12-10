import { useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { creerBrouillon, listerTemplates } from "@/db";
import { Presentation } from "@/features/presentation/Presentation";
import { useCabinetCourant } from "./reglages/Cabinet";

/** Guide de l'application : la présentation du premier lancement, rouvrable depuis l'accueil. */
export function Guide() {
  const navigate = useNavigate();
  const cabinet = useCabinetCourant();
  const templates = useLiveQuery(() => (cabinet ? listerTemplates(cabinet.id) : []), [cabinet?.id]);
  if (!cabinet || !templates) return <p className="p-6 text-muted-foreground">Chargement…</p>;
  return (
    <Presentation
      mode="guide"
      template={templates.find((t) => t.parDefaut) ?? templates[0]}
      onRetour={() => void navigate({ to: "/" })}
      onNouveauDevis={async () => {
        const id = await creerBrouillon();
        await navigate({ to: "/devis/$id", params: { id } });
      }}
    />
  );
}
