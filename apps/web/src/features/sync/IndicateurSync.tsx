import { Link } from "@tanstack/react-router";
import { AlertCircle, Cloud, CloudOff, RefreshCw } from "lucide-react";
import { momentRelatif } from "@/lib/dates";
import { useTic } from "@/lib/useTic";
import { useSync } from "./moteur";

/** État de la synchronisation, dans l'en-tête de l'accueil (seulement si l'appareil est connecté). */
export function IndicateurSync() {
  const { statut, derniere } = useSync();
  useTic();
  if (statut === "deconnecte") return null;
  const probleme = statut === "erreur" || statut === "session_expiree";
  const libelle =
    statut === "en_cours"
      ? "Synchronisation en cours"
      : statut === "hors_ligne"
        ? "Hors ligne : synchronisation au retour du réseau"
        : probleme
          ? "Synchronisation en échec : voir le détail"
          : derniere
            ? `Synchronisé ${momentRelatif(derniere)}`
            : "Synchronisation";
  const Icone = statut === "en_cours" ? RefreshCw : statut === "hors_ligne" ? CloudOff : probleme ? AlertCircle : Cloud;
  return (
    <Link
      to="/reglages/compte"
      aria-label={libelle}
      title={libelle}
      className={`inline-flex size-10 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${probleme ? "text-destructive" : "text-muted-foreground"}`}
    >
      <Icone className={`size-4 ${statut === "en_cours" ? "animate-spin" : ""}`} />
    </Link>
  );
}
