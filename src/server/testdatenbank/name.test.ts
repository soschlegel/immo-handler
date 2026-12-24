import { describe, expect, it } from "vitest";
import { arbeiterName, gehoertZu, istArbeiterDatenbank, mitDatenbank, vorlagenName } from "./name";

const url = (name: string) => `postgresql://immo:immo@localhost:5432/${name}`;

describe("Namen der Test-Datenbanken", () => {
  it("nimmt als Vorlage nur Datenbanken, deren Name auf _test endet", () => {
    expect(vorlagenName(url("immo_test"))).toBe("immo_test");
    expect(vorlagenName(`${url("immo_paket_test")}?schema=public`)).toBe("immo_paket_test");
    for (const n of ["immo", "immo_dev", "immo_test_w1", "immo_test_w1_test", "immo_testdaten", 'x"; DROP_test', `${"a".repeat(50)}_test`]) expect(vorlagenName(url(n)), n).toBeNull();
    expect(vorlagenName(undefined)).toBeNull();
    expect(vorlagenName("")).toBeNull();
  });

  it("geleert werden nur Datenbanken der Arbeiter, nie die Vorlage oder eine andere", () => {
    expect(istArbeiterDatenbank(url("immo_test_w3_test"))).toBe(true);
    for (const n of ["immo_test", "immo_dev", "immo_dev_w1", "immo_test_w_test", "immo_test_w1", "immo_test_w1_dev"]) expect(istArbeiterDatenbank(url(n)), n).toBe(false);
    expect(istArbeiterDatenbank(`${url("immo_dev")}?x=/immo_test_w1_test`)).toBe(false);
    expect(istArbeiterDatenbank(undefined)).toBe(false);
  });

  it("räumt nur die eigenen Arbeiter-Datenbanken weg", () => {
    expect(gehoertZu("immo_test", arbeiterName("immo_test", 12))).toBe(true);
    for (const n of ["immo_test", "immo_paket_test_w1_test", "immo_test_w1", "immo_test_wx_test", "immo_dev"]) expect(gehoertZu("immo_test", n), n).toBe(false);
  });

  it("tauscht nur den Namen der Datenbank", () => {
    expect(mitDatenbank("postgresql://u:p%40w@h:5434/immo_test?sslmode=disable", "immo_test_w2_test")).toBe("postgresql://u:p%40w@h:5434/immo_test_w2_test?sslmode=disable");
  });
});
