/** Fréquence attendue par les modèles de reconnaissance vocale : suffisante pour la voix, fichier léger. */
export const FREQUENCE_DICTEE = 16_000;

/** Encode des échantillons mono [-1, 1] en WAV PCM 16 bits. */
export function encoderWav(echantillons: Float32Array, frequence: number): Blob {
  const octets = echantillons.length * 2;
  const tampon = new ArrayBuffer(44 + octets);
  const v = new DataView(tampon);
  const ecrireTexte = (pos: number, texte: string) => {
    for (let i = 0; i < texte.length; i++) v.setUint8(pos + i, texte.charCodeAt(i));
  };
  ecrireTexte(0, "RIFF");
  v.setUint32(4, 36 + octets, true);
  ecrireTexte(8, "WAVE");
  ecrireTexte(12, "fmt ");
  v.setUint32(16, 16, true); // taille du bloc fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, frequence, true);
  v.setUint32(28, frequence * 2, true); // octets par seconde
  v.setUint16(32, 2, true); // octets par échantillon
  v.setUint16(34, 16, true); // bits par échantillon
  ecrireTexte(36, "data");
  v.setUint32(40, octets, true);
  for (let i = 0; i < echantillons.length; i++) {
    const s = Math.max(-1, Math.min(1, echantillons[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([tampon], { type: "audio/wav" });
}

/**
 * Convertit un enregistrement du navigateur (webm/opus, mp4/aac…) en WAV mono 16 kHz,
 * format accepté par tous les fournisseurs. Le rééchantillonnage passe par OfflineAudioContext.
 */
export async function versWav(enregistrement: Blob): Promise<Blob> {
  const contexte = new AudioContext();
  try {
    const source = await contexte.decodeAudioData(await enregistrement.arrayBuffer());
    const longueur = Math.ceil(source.duration * FREQUENCE_DICTEE);
    const horsLigne = new OfflineAudioContext(1, Math.max(1, longueur), FREQUENCE_DICTEE);
    const lecteur = horsLigne.createBufferSource();
    lecteur.buffer = source;
    lecteur.connect(horsLigne.destination);
    lecteur.start();
    const rendu = await horsLigne.startRendering();
    return encoderWav(rendu.getChannelData(0), FREQUENCE_DICTEE);
  } finally {
    void contexte.close();
  }
}
