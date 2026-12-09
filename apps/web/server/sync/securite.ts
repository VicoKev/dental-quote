import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Mots de passe : scrypt (intégré à Node, sans module natif à compiler).
 * Paramètres OWASP : N = 2^17, r = 8, p = 1 (≈ 128 Mo, ~0,3 s) — réglables pour les tests.
 */
const PARAMS = { N: 2 ** 17, r: 8, p: 1 };
const LONGUEUR_CLE = 32;

function deriver(motDePasse: string, sel: Buffer, p: typeof PARAMS): Promise<Buffer> {
  return new Promise((ok, ko) =>
    scrypt(motDePasse.normalize("NFKC"), sel, LONGUEUR_CLE, { ...p, maxmem: 256 * 1024 * 1024 }, (e, cle) => (e ? ko(e) : ok(cle))),
  );
}

export async function hacherMotDePasse(motDePasse: string, p = PARAMS): Promise<string> {
  const sel = randomBytes(16);
  const cle = await deriver(motDePasse, sel, p);
  return `scrypt$${p.N}$${p.r}$${p.p}$${sel.toString("base64url")}$${cle.toString("base64url")}`;
}

export async function verifierMotDePasse(motDePasse: string, empreinte: string): Promise<boolean> {
  const [algo, N, r, p, sel, cle] = empreinte.split("$");
  if (algo !== "scrypt" || !sel || !cle) return false;
  const attendue = Buffer.from(cle, "base64url");
  const obtenue = await deriver(motDePasse, Buffer.from(sel, "base64url"), { N: Number(N), r: Number(r), p: Number(p) });
  return obtenue.length === attendue.length && timingSafeEqual(obtenue, attendue);
}

/** Empreinte d'un secret à forte entropie (jeton, code) : SHA-256 suffit, la base ne garde jamais le secret. */
export const empreinte = (secret: string) => createHash("sha256").update(secret).digest("base64url");

/** Jeton d'appareil : 256 bits aléatoires, gardé par l'appareil, révocable côté serveur. */
export const nouveauJeton = () => randomBytes(32).toString("base64url");

/** Sans caractères ambigus (0/O, 1/I/L) : le code se lit et se recopie d'un écran à l'autre. */
const ALPHABET_CODE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function nouveauCode(longueur = 8): string {
  let code = "";
  for (let i = 0; i < longueur; i++) code += ALPHABET_CODE[randomInt(ALPHABET_CODE.length)];
  return code;
}
/** Tolère espaces, tirets et minuscules à la saisie. */
export const normaliserCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Lettre d'appareil : A…Z, puis AA, AB… (jamais réattribuée dans un cabinet). */
export function lettreAppareil(index: number): string {
  let n = index;
  let lettre = "";
  do {
    lettre = String.fromCharCode(65 + (n % 26)) + lettre;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return lettre;
}
