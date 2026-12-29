import { describe, expect, it } from "vitest";
import { leseAngaben, werteAus, type Angaben } from "./angaben";
import { feldName } from "./feldnamen";
import { pruefeAngaben } from "./pruefung";

const HEUTE = new Date("2026-06-01T00:00:00.000Z");
const offen = (a: Angaben) => pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: true }).filter((h) => h.stufe === "fehler").map((h) => h.feld);

function leer(aendern: (a: Angaben) => void = () => {}): Angaben {
  const a = structuredClone(leseAngaben({}));
  aendern(a);
  return a;
}

describe("Namen der Felder im Mietvertrag", () => {
  const FAELLE: [string, (a: Angaben) => void][] = [
    ["leerer Entwurf", () => {}],
    [
      "Zeitmietvertrag mit Staffeln, alle Schalter",
      (a) => {
        a.mietzeit.art = "ZEITMIETVERTRAG";
        a.miete.erhoehung = "STAFFEL";
        a.miete.staffeln = [{ ab: "", betrag: "" }];
        a.miete.bremse = "VORMIETE";
        a.mietsache.art = "ANDERES";
        a.mietsache.raeume = ["SONSTIGES"];
        a.mietsache.schluessel = [{ art: "Haustür", anzahl: "" }, { art: "", anzahl: "x" }];
        a.betriebskosten.heizung = "GETRENNT";
        a.zustand.art = "BESCHREIBUNG";
        a.schoenheitsreparaturen = "MIETER";
        a.kleinreparaturen.aktiv = true;
        a.mieter = [{ name: "", geburtsdatum: "31.31.", anschrift: "", email: "x", telefon: "" }];
        a.weitereVermieter = [{ ...a.weitereVermieter[0], name: "", anschrift: "" }];
      },
    ],
    [
      "Haus mit Teilgrundstück, Kündigungsverzicht, Ausnahme, leere Staffeln",
      (a) => {
        a.mietsache.art = "HAUS";
        a.haus.grundstueck = "TEIL";
        a.haus.grundstueckFlaeche = "viel";
        a.mietzeit.verzicht = true;
        a.miete.bremse = "AUSNAHME";
        a.miete.erhoehung = "STAFFEL";
        a.miete.staffeln = [];
        a.mietsache.wohnflaeche = "viel";
        a.mietsache.zimmer = "viele";
        a.mietsache.personen = "x";
        a.vermieter.email = "x";
        a.kaution.betrag = "x";
        a.anlagen.energieausweis = true;
        a.anlagen.energieausweisDatum = "x";
        a.abschluss.datum = "x";
      },
    ],
  ];
  it.each(FAELLE)("jede fehlende oder ungültige Angabe hat einen Namen: %s", (_, aendern) => {
    const a = leer(aendern);
    const felder = offen(a);
    expect(felder.length).toBeGreaterThan(3);
    expect(felder.filter((f) => feldName(f, a) === null)).toEqual([]);
  });

  it("nennt Schlüssel mit ihrer Art, Mieter und Staffeln mit ihrer Nummer", () => {
    const a = leer((x) => {
      x.mietsache.schluessel = [{ art: "Haustür", anzahl: "" }, { art: "", anzahl: "" }];
    });
    expect(feldName("mietsache.schluessel.0.anzahl", a)).toBe("Anzahl der Schlüssel „Haustür“");
    expect(feldName("mietsache.schluessel.1.anzahl", a)).toBe("Anzahl der Schlüssel in Zeile 2");
    expect(feldName("mieter.1.name", a)).toBe("Mieter 2: Name");
    expect(feldName("weitereVermieter.0.anschrift", a)).toBe("Vermieter 2: Anschrift");
    expect(feldName("miete.staffeln.2.ab", a)).toBe("Staffel 3: Beginn");
    expect(feldName("gibt.es.nicht", a)).toBeNull();
  });
});
