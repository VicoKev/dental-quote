import type { ErreurApiSync } from "@dental-quote/core";

export class ErreurSync extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statut = 0,
  ) {
    super(message);
    this.name = "ErreurSync";
  }
}

/** Remplaçable dans les tests (serveur en mémoire). */
let fetchApi: typeof fetch = (...args) => fetch(...args);
export function utiliserFetch(f: typeof fetch) {
  fetchApi = f;
}

export async function appelerApi<T>(
  chemin: string,
  { methode = "GET", corps, jeton }: { methode?: string; corps?: unknown; jeton?: string } = {},
): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ErreurSync("hors_ligne", "Pas de connexion Internet. Vos devis restent enregistrés sur cet appareil.");
  }
  let reponse: Response;
  try {
    reponse = await fetchApi(`/api${chemin}`, {
      method: methode,
      headers: {
        ...(corps === undefined ? {} : { "content-type": "application/json" }),
        ...(jeton ? { authorization: `Bearer ${jeton}` } : {}),
      },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch {
    throw new ErreurSync("reseau", "Serveur injoignable. Vérifiez la connexion et réessayez.");
  }
  if (!reponse.ok) {
    const e = (await reponse.json().catch(() => null)) as ErreurApiSync | null;
    throw new ErreurSync(e?.erreur ?? "serveur", e?.message ?? "Erreur du serveur. Réessayez dans un instant.", reponse.status);
  }
  return (await reponse.json()) as T;
}
