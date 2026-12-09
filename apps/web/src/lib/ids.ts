/** UUID v7 : triable par date de création, généré sur l'appareil. */
export function genererId(): string {
  const octets = new Uint8Array(16);
  crypto.getRandomValues(octets);
  const ms = Date.now();
  octets[0] = Math.floor(ms / 2 ** 40) & 0xff;
  octets[1] = Math.floor(ms / 2 ** 32) & 0xff;
  octets[2] = (ms >>> 24) & 0xff;
  octets[3] = (ms >>> 16) & 0xff;
  octets[4] = (ms >>> 8) & 0xff;
  octets[5] = ms & 0xff;
  octets[6] = (octets[6]! & 0x0f) | 0x70; // version 7
  octets[8] = (octets[8]! & 0x3f) | 0x80; // variante RFC 4122
  const hex = Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Horodatage courant. Sera remplacé par une horloge hybride (HLC) avec la synchronisation. */
export function maintenant(): string {
  return new Date().toISOString();
}
