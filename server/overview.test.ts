import { describe, expect, it } from "vitest";
import { bucketFor, bucketKeys, periodRange } from "./overview";

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe("périodes du tableau de bord", () => {
  it("compare le mois en cours au mois précédent, à la même date", () => {
    expect(periodRange("month", at(2026, 12, 18, 14, 30))).toEqual({
      start: at(2026, 12, 1),
      previousStart: at(2026, 11, 1),
      previousEnd: at(2026, 11, 18, 14, 30),
    });
  });

  it("ne déborde pas quand le mois précédent est plus court", () => {
    expect(periodRange("month", at(2026, 3, 31, 12)).previousEnd).toEqual(at(2026, 2, 28, 12));
  });

  it("change bien d'année en janvier", () => {
    const range = periodRange("month", at(2027, 1, 5, 9));
    expect(range.previousStart).toEqual(at(2026, 12, 1));
    expect(range.previousEnd).toEqual(at(2026, 12, 5, 9));
  });

  it("fait commencer la semaine le lundi, même un dimanche", () => {
    expect(periodRange("week", at(2026, 12, 20, 20)).start).toEqual(at(2026, 12, 14));
    expect(periodRange("week", at(2026, 12, 14, 8)).start).toEqual(at(2026, 12, 14));
  });

  it("n'a pas de comparaison pour « Tout »", () => {
    expect(periodRange("all", at(2026, 12, 18)).previousStart).toBeNull();
  });
});

describe("cases du graphique", () => {
  it("remplit tous les jours du mois jusqu'à aujourd'hui", () => {
    const keys = bucketKeys("day", at(2026, 12, 1), at(2026, 12, 18, 14));
    expect(keys).toHaveLength(18);
    expect(keys[0]).toBe("2026-12-01");
    expect(keys.at(-1)).toBe("2026-12-18");
  });

  it("ne saute aucun jour au changement d'heure", () => {
    expect(bucketKeys("day", at(2026, 10, 24), at(2026, 10, 27, 12))).toEqual(["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]);
  });

  it("s'arrête à l'heure en cours", () => {
    expect(bucketKeys("hour", at(2026, 12, 18), at(2026, 12, 18, 13, 10), 11)).toEqual(["11", "12", "13"]);
    expect(bucketKeys("hour", at(2026, 12, 18), at(2026, 12, 18, 7), 10)).toEqual(["07"]);
  });

  it("passe aux mois quand l'historique est long", () => {
    expect(bucketFor("all", at(2026, 12, 1), at(2026, 12, 18))).toBe("day");
    expect(bucketFor("all", at(2026, 1, 1), at(2026, 12, 18))).toBe("month");
    expect(bucketKeys("month", at(2026, 11, 20), at(2027, 1, 3))).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
