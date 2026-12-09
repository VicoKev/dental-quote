import { describe, expect, it } from "vitest";
import { encoderWav } from "./wav";

describe("encoderWav", () => {
  it("produit un en-tête WAV PCM 16 bits mono valide", async () => {
    const blob = encoderWav(new Float32Array([0, 1, -1, 0.5]), 16_000);
    const v = new DataView(await blob.arrayBuffer());
    const texte = (pos: number) => String.fromCharCode(...new Uint8Array(v.buffer, pos, 4));
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 8);
    expect([texte(0), texte(8), texte(12), texte(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16_000);
    expect(v.getUint32(40, true)).toBe(8);
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([0, 32767, -32768]);
  });

  it("borne les échantillons hors plage", async () => {
    const v = new DataView(await encoderWav(new Float32Array([3, -3]), 8000).arrayBuffer());
    expect([v.getInt16(44, true), v.getInt16(46, true)]).toEqual([32767, -32768]);
  });
});
