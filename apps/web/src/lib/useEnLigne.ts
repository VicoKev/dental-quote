import { useSyncExternalStore } from "react";

function abonner(rappel: () => void) {
  window.addEventListener("online", rappel);
  window.addEventListener("offline", rappel);
  return () => {
    window.removeEventListener("online", rappel);
    window.removeEventListener("offline", rappel);
  };
}

/** Vrai si l'appareil a une connexion réseau. */
export function useEnLigne(): boolean {
  return useSyncExternalStore(abonner, () => navigator.onLine, () => true);
}
