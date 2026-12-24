// Erfundene Schreiben für Setz-Tests und Beispiel-PDFs (Paket „umbruch“; nur in Tests und Prüfskripten verwenden):
// Mahnung bzw. Zahlungserinnerung mit n offenen Monaten, Kautionsabrechnung mit n Bewegungen, Nebenkostenschreiben.
// Wahlweise mit zwei Mietern und mehreren Eigentümern.

import { baueKautionsSchreiben, type KautionsBewegungText } from "@/lib/kaution/schreiben";
import type { MahnArt } from "@/lib/mahnwesen/regeln";
import { baueMahnschreiben } from "@/lib/mahnwesen/schreiben";
import { baueSchreiben } from "@/lib/nebenkosten/schreiben";
import type { Brief, BriefMieter, BriefVermieter, Mietsache } from "@/lib/schreiben/brief";
import type { AufstellungsDaten } from "@/server/nebenkosten/pdf";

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

const mieter = (b: Beteiligte): BriefMieter[] => [{ name: "Erika Musterfrau", anrede: "FRAU" }, ...(b.zweiMieter ? [{ name: "Hans Musterfrau", anrede: "HERR" as const }] : [])];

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
    kostenCent: 248_000,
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
  return { ...s, nachTabelle: [...fuell, ...s.nachTabelle] };
}

export const TEST_AUFSTELLUNG: AufstellungsDaten = {
  titel: "Aufstellung der Betriebskosten 01.01.2025 bis 31.12.2025",
  unterzeilen: ["Lindenweg 7 (WE 3), 12345 Musterstadt · Mieter: Erika Musterfrau", "Abrechnungszeitraum 01.01.2025 bis 31.12.2025"],
  tabelle: {
    spalten: [
      { titel: "Kostenart", anteil: 2 },
      { titel: "Haus gesamt 2025", anteil: 1.3, rechts: true },
      { titel: "Verteilung", anteil: 2.2 },
      { titel: "Ihr Anteil", anteil: 1.1, rechts: true },
    ],
    zeilen: [
      ["Grundsteuer", "1.200,00 €", "Wohnfläche 70,00 von 400,00 m²", "210,00 €"],
      ["Kaltwasser", "2.400,00 €", "Verbrauch 40 von 300 m³", "320,00 €"],
    ],
  },
  summe: ["Summe der Betriebskosten", "530,00 €"],
  abzuege: [["abzüglich Ihrer Vorauszahlungen", "− 280,00 €"]],
  ergebnis: ["Nachzahlung", "250,00 €"],
  erlaeuterungen: [{ titel: "Wohnfläche", text: "Anteil nach Quadratmetern." }],
  vermerke: [],
  anlage35a: [],
};
