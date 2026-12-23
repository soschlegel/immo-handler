// Erfundene Schreiben für Setz-Tests und Beispiel-PDFs (Paket „umbruch“; nur in Tests und Prüfskripten verwenden):
// Mahnung bzw. Zahlungserinnerung mit n offenen Monaten, Kautionsabrechnung mit n Bewegungen, Nebenkostenschreiben.
// Wahlweise mit zwei Mietern und mehreren Eigentümern.

import { baueKautionsSchreiben, type KautionsBewegungText } from "@/lib/kaution/schreiben";
import type { MahnArt } from "@/lib/mahnwesen/regeln";
import { baueMahnschreiben } from "@/lib/mahnwesen/schreiben";
import { baueSchreiben } from "@/lib/nebenkosten/schreiben";
import type { Brief, BriefVermieter, Mietsache } from "@/lib/schreiben/brief";

export const TEST_DATUM = new Date(Date.UTC(2026, 11, 22));

export interface Beteiligte {
  /** zwei Mieter statt einer Mieterin */
  zweiMieter?: boolean;
  /** drei Eigentümer (einer vertreten) statt eines */
  mehrereEigentuemer?: boolean;
}

const MIETSACHE: Mietsache = { art: "WOHNUNG", bezeichnung: "WE 3", strasse: "Lindenweg 7", plz: "12345", ort: "Musterstadt" };

function vermieter(b: Beteiligte): BriefVermieter[] {
  const erste: BriefVermieter = { name: "Max Mustermann", anschrift: "Ahornallee 1\n12345 Musterstadt", vertretenDurch: null, email: "max@example.com", telefon: "0123 456789" };
  if (!b.mehrereEigentuemer) return [erste];
  return [
    erste,
    { name: "Petra Beispiel", anschrift: "Ahornallee 1\n12345 Musterstadt", vertretenDurch: null, email: null, telefon: null },
    { name: "Grundbesitz Muster GbR", anschrift: "Birkenstraße 9\n54321 Beispielhausen", vertretenDurch: "Karla Probe", email: null, telefon: null },
  ];
}

const mieter = (b: Beteiligte) => (b.zweiMieter ? ["Erika Musterfrau", "Hans Musterfrau"] : ["Erika Musterfrau"]);

/** Mahnung oder Zahlungserinnerung mit `monate` offenen Monaten (ab Januar 2025), optional mit Zusatztext. */
export function testMahnung(monate: number, o: Beteiligte & { art?: MahnArt; zusatz?: string } = {}): Brief {
  return baueMahnschreiben({
    art: o.art ?? "MAHNUNG",
    vermieter: vermieter(o),
    bank: { iban: "DE02120300000000202051", kontoinhaber: "Max Mustermann", bank: "Beispielbank" },
    mieter: mieter(o),
    mietsache: MIETSACHE,
    datum: TEST_DATUM,
    fristBis: new Date(Date.UTC(2026, 11, 29)),
    posten: Array.from({ length: monate }, (_, i) => ({
      schluessel: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`,
      offenCent: 85_000,
      faelligAm: new Date(Date.UTC(2025 + Math.floor(i / 12), i % 12, 3)),
    })),
    erinnerungVom: o.art === "ERINNERUNG" ? null : new Date(Date.UTC(2026, 10, 15)),
    kontoAb: null,
    zusatz: o.zusatz ?? null,
  });
}

/** Kautionsabrechnung mit `bewegungen` Bewegungen (Raten, Zinsen, Einbehalte im Wechsel). */
export function testKaution(bewegungen: number, o: Beteiligte = {}): Brief {
  const liste: KautionsBewegungText[] = Array.from({ length: bewegungen }, (_, i) => {
    const datum = new Date(Date.UTC(2020 + Math.floor(i / 12), i % 12, 5));
    if (i % 5 === 4) return { datum, art: "EINBEHALT", betragCent: 2_500, grund: "SCHADEN", text: `Reparatur Nummer ${i + 1} am Fensterrahmen` };
    if (i % 3 === 2) return { datum, art: "ZINSEN", betragCent: 120, text: null };
    return { datum, art: "EINZAHLUNG", betragCent: 30_000, text: `Rate ${i + 1}` };
  });
  return baueKautionsSchreiben({
    vermieter: vermieter(o),
    mieter: mieter(o),
    mietsache: MIETSACHE,
    datum: TEST_DATUM,
    ende: new Date(Date.UTC(2026, 9, 31)),
    rueckgabe: new Date(Date.UTC(2026, 9, 31)),
    vereinbartCent: 180_000,
    anlage: "KAUTIONSKONTO",
    bank: "Beispielbank",
    bewegungen: liste,
    mieterKonto: "DE02 1203 0000 0000 2020 51",
    rueckzahlungAm: new Date(Date.UTC(2027, 0, 15)),
  });
}

/** Anschreiben der Nebenkostenabrechnung; `fuellAbsaetze` zusätzliche Absätze verlängern es gezielt. */
export function testNebenkostenSchreiben(fuellAbsaetze: number, o: Beteiligte = {}) {
  const s = baueSchreiben({
    vermieter: vermieter(o),
    bank: { iban: "DE02120300000000202051", kontoinhaber: "Max Mustermann", bank: "Beispielbank" },
    mieter: mieter(o),
    mietsache: MIETSACHE,
    zeitraum: { von: new Date(Date.UTC(2025, 0, 1)), bis: new Date(Date.UTC(2025, 11, 31)) },
    mietzeit: null,
    kostenCent: 245_000,
    co2AbzugCent: 3_000,
    vorauszahlungenCent: 220_000,
    ergebnisCent: 25_000,
    datum: TEST_DATUM,
    faelligAm: new Date(Date.UTC(2027, 0, 21)),
    ersatzAufteilung: true,
    neueVorauszahlung: { ab: new Date(Date.UTC(2027, 1, 1)), betragCent: 21_000, bisherCent: 19_000 },
  });
  const fuell = Array.from(
    { length: fuellAbsaetze },
    (_, i) => `Ergänzender Hinweis ${i + 1}: Die Aufteilung der Kosten für Wasser, Heizung und Hausreinigung folgt den Angaben in der beigefügten Aufstellung und den Vereinbarungen im Mietvertrag.`,
  );
  return { ...s, absaetze: [...s.absaetze.slice(0, 1), ...fuell, ...s.absaetze.slice(1)] };
}

export const TEST_AUFSTELLUNG = {
  titel: "Betriebskostenabrechnung 01.01.2025 bis 31.12.2025",
  angaben: [
    ["Mietsache", "WE 3, Lindenweg 7, 12345 Musterstadt"],
    ["Zeitraum", "01.01.2025 bis 31.12.2025"],
  ] as [string, string][],
  zeilen: [
    { kostenart: "Grundsteuer", bezeichnung: "", gesamt: "1.200,00 €", schluessel: "Wohnfläche", anteil: "70 von 400 m²", zeit: "", betrag: "210,00 €", betragCent: 21_000, soGerechnet: "", vermerk: null },
    { kostenart: "Wasser", bezeichnung: "Kaltwasser", gesamt: "2.400,00 €", schluessel: "Verbrauch", anteil: "40 von 300 m³", zeit: "", betrag: "320,00 €", betragCent: 32_000, soGerechnet: "", vermerk: null },
  ],
  summen: [["Summe Ihrer Kosten", "530,00 €"]] as [string, string][],
  ergebnis: ["Nachzahlung", "250,00 €"] as [string, string],
  erlaeuterungen: ["Wohnfläche: Anteil nach Quadratmetern."],
  vermerke: [],
  co2: null,
  anlage35a: [],
};
