import { describe, expect, it } from "vitest";
import { dateRelative, joursDepuis, momentRelatif } from "./dates";

describe("dates", () => {
  const maintenant = new Date(2026, 11, 8, 10, 0);
  it("affiche aujourd'hui / hier / date", () => {
    expect(dateRelative(new Date(2026, 11, 8, 0, 5).toISOString(), maintenant)).toBe("aujourd'hui");
    expect(dateRelative(new Date(2026, 11, 7, 23, 50).toISOString(), maintenant)).toBe("hier");
    expect(dateRelative(new Date(2026, 11, 1, 12).toISOString(), maintenant)).toBe("01/12/2026");
  });
  it("compte les jours écoulés", () => {
    expect(joursDepuis(new Date(2026, 11, 1, 10).toISOString(), maintenant.getTime())).toBe(7);
  });
});

describe("momentRelatif", () => {
  const maintenant = new Date(2026, 11, 8, 15, 0);
  it("précise les minutes puis l'heure dans la journée", () => {
    expect(momentRelatif(new Date(2026, 11, 8, 14, 59, 40).toISOString(), maintenant)).toBe("à l'instant");
    expect(momentRelatif(new Date(2026, 11, 8, 14, 55).toISOString(), maintenant)).toBe("il y a 5 min");
    expect(momentRelatif(new Date(2026, 11, 8, 9, 5).toISOString(), maintenant)).toBe("à 09:05");
    expect(momentRelatif(new Date(2026, 11, 7, 9, 5).toISOString(), maintenant)).toBe("hier");
  });
});
