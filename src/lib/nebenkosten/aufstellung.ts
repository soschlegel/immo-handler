// Aufstellung je Kostenart für Oberfläche und Schreiben (Paket „nebenkosten“): Texte zu Gesamtbetrag, Schlüssel,
// Anteil, Zeitanteil und „So gerechnet“. Reine Funktionen; Geld nur über `euroText`.
//
// Regeln:
// 1. Ein Posten mit strukturierten Angaben zeigt Gesamtbetrag × Anteil × Zeitanteil = Betrag; die Rundung gleicht
//    Restcent zwischen den Zeiträumen und Einheiten aus (Summe = Gesamtbetrag), darum kann der Betrag um einen Cent
//    vom einzeln gerechneten Produkt abweichen.
// 2. Ein Posten ohne strukturierte Angaben (ältere Abrechnungen, freie Posten) zeigt nur Betrag und den freien Schlüssel.
// 3. Nur umlagefähige Posten gehören in die Aufstellung für den Mieter.
//
// 4. Verbrauch nennt die Einheit des Zählers (Paket „schreiben2“); ältere Posten ohne Einheit zeigen beim Zeitanteil Prozent.
// 5. Für das Schreiben: „Haus gesamt“ bleibt leer („–“), wenn der Gesamtbetrag des Hauses nicht erfasst ist (Hausgeld-Posten
//    nur mit dem Anteil der Einheit); „Wohnung im Jahr“ kommt aus `einheitBetrag`.
//
// Beispiel: Müllabfuhr 1.200,00 € · Wohnfläche 60,00 m² von 200,00 m² · 275/365 Tage → 271,23 €.

import { euroText } from "@/lib/geld";
import { AUFTEILUNG_TEXT, kostenartText, type Aufteilung } from "./kostenarten";
import { einheitBetrag } from "./einheit-betrag";
import { anteilText, bruchProzentText, mengenPaar, SCHLUESSEL_TEXT, verteilungText, type Bruch, type Umlageschluessel } from "./schluessel";
import { gradtagPromilleText } from "./zeit";

export interface AufstellungsPosten {
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: boolean;
  schluessel: string | null;
  kostenart: number | null;
  umlageschluessel: Umlageschluessel | null;
  gesamtbetragCent: number | null;
  anteil: Bruch | null;
  aufteilung: Aufteilung | null;
  zeit: Bruch | null;
  aufteilungVermerk: string | null;
  /** Paket „schreiben2“ (fehlt bei älteren Posten) */
  einheitBetragCent?: number | null;
  mengenEinheit?: string | null;
  zeitEinheit?: string | null;
  /** Mengen in m², m³ … statt Gewichten der Hausverteilung (`AnteilAngaben`) */
  natuerlich?: boolean;
  /** Schlüssel „Personen“: Der Zeitanteil zählt Tage statt Personentage (alle Posten außer denen aus den Hauskosten). */
  zeitInTagen?: boolean;
}

export interface AufstellungsZeile {
  kostenart: string;
  bezeichnung: string;
  gesamt: string;
  schluessel: string;
  anteil: string;
  zeit: string;
  betrag: string;
  betragCent: number;
  soGerechnet: string;
  vermerk: string | null;
  /** Spalten des Schreibens (Regel 5); null = unbekannt */
  gesamtCent: number | null;
  einheitCent: number | null;
  verteilung: string;
  /** „306 von 365 Tagen“, „Gradtage 800 von 1.000“, „1.250 von 1.500 kWh“; leer ohne Angabe */
  mietzeit: string;
}

/**
 * Zeitanteil als Text, z. B. „275/365 Tage“, „Gradtage 550,0 ‰ von 1.000,0 ‰“, „Verbrauch 47,500 von 60,000“. Beim
 * Schlüssel „Personen“ sind die Gewichte Personentage (Paket „schreiben“: vorher stand dort „Tage“).
 */
export function zeitText(aufteilung: Aufteilung | null, zeit: Bruch | null, schluessel?: Umlageschluessel | null, zeitEinheit?: string | null): string {
  if (!aufteilung || !zeit) return "";
  if (zeit.zaehler === zeit.nenner) return "ganzer Zeitraum";
  switch (aufteilung) {
    case "TAGE":
      return `${zeit.zaehler}/${zeit.nenner} ${schluessel === "PERSONEN" ? "Personentage" : "Tage"}`;
    case "GRADTAGE":
      // Gewichte sind Gradtag-Einheiten (`zeit.ts`), gespeichert ungekürzt.
      // „Promille“ ausgeschrieben: die Schrift der PDFs enthält das Zeichen ‰ nicht.
      return `Gradtage ${gradtagPromilleText(zeit.zaehler)} von ${gradtagPromilleText(zeit.nenner)} Promille`;
    case "ZAEHLER":
      return zeitEinheit ? `Verbrauch ${mengenPaar({ zaehler: zeit.zaehler / 1000, nenner: zeit.nenner / 1000 })} ${zeitEinheit}` : `Verbrauch ${bruchProzentText(zeit)}`;
    case "GANZ":
      return "ganz";
  }
}

/** Spalte „Ihre Mietzeit“ des Schreibens. */
export function mietzeitText(p: Pick<AufstellungsPosten, "aufteilung" | "zeit" | "umlageschluessel" | "zeitEinheit" | "zeitInTagen">): string {
  const { aufteilung, zeit } = p;
  if (!aufteilung || !zeit) return "";
  if (zeit.zaehler === zeit.nenner) return "ganz";
  switch (aufteilung) {
    case "TAGE":
      return `${mengenPaar(zeit)} ${p.umlageschluessel === "PERSONEN" && !p.zeitInTagen ? "Personentagen" : "Tagen"}`;
    case "GRADTAGE":
      return `Gradtage ${gradtagPromilleText(zeit.zaehler).replace(/,0$/, "")} von ${gradtagPromilleText(zeit.nenner).replace(/,0$/, "")}`;
    case "ZAEHLER":
      return p.zeitEinheit ? `${mengenPaar({ zaehler: zeit.zaehler / 1000, nenner: zeit.nenner / 1000 })} ${p.zeitEinheit}` : `${bruchProzentText(zeit)} laut Zähler`;
    case "GANZ":
      return "ganz";
  }
}

/** Gesamtbetrag des Hauses, wenn er wirklich erfasst ist (Regel 5). */
function hausGesamt(p: AufstellungsPosten, einheitCent: number | null): number | null {
  if (p.umlageschluessel === null || p.gesamtbetragCent === null) return null;
  const ohneAnteil = !p.anteil || p.anteil.zaehler === p.anteil.nenner;
  return p.umlageschluessel === "HAUSVERWALTUNG" && ohneAnteil && p.gesamtbetragCent === einheitCent ? null : p.gesamtbetragCent;
}

/** `art`: Art der Einheit (Wohnung, Haus, Stellplatz) für das Wort „Wohnfläche“. */
export function aufstellungsZeile(p: AufstellungsPosten, art?: string | null): AufstellungsZeile {
  const angaben = { einheit: p.mengenEinheit, natuerlich: p.natuerlich };
  const einheitCent = einheitBetrag(p);
  const strukturiert = p.umlageschluessel !== null && p.gesamtbetragCent !== null;
  const schluessel = p.umlageschluessel ? SCHLUESSEL_TEXT[p.umlageschluessel] : (p.schluessel ?? "");
  const anteil = p.umlageschluessel ? anteilText(p.umlageschluessel, p.anteil, angaben) : "";
  const zeit = zeitText(p.aufteilung, p.zeit, p.zeitInTagen ? null : p.umlageschluessel, p.zeitEinheit);
  const teile = strukturiert
    ? [
        euroText(p.gesamtbetragCent!),
        p.anteil && p.anteil.zaehler !== p.anteil.nenner ? `× ${anteil} (${bruchProzentText(p.anteil)})` : null,
        p.zeit && p.zeit.zaehler !== p.zeit.nenner
          ? p.aufteilung === "ZAEHLER"
            ? `× ${zeit} (${AUFTEILUNG_TEXT.ZAEHLER})`
            : `× ${zeit} (${bruchProzentText(p.zeit)}, ${p.umlageschluessel === "PERSONEN" && !p.zeitInTagen && p.aufteilung === "TAGE" ? "nach Personentagen" : AUFTEILUNG_TEXT[p.aufteilung ?? "TAGE"]})`
          : null,
      ].filter(Boolean)
    : [];
  return {
    kostenart: kostenartText(p.kostenart),
    bezeichnung: p.bezeichnung,
    gesamt: strukturiert ? euroText(p.gesamtbetragCent!) : "",
    schluessel,
    anteil,
    zeit,
    betrag: euroText(p.betragCent),
    betragCent: p.betragCent,
    soGerechnet: strukturiert ? `${teile.join(" ")} = ${euroText(p.betragCent)}` : `eingetragener Betrag ${euroText(p.betragCent)}`,
    vermerk: p.aufteilungVermerk,
    gesamtCent: hausGesamt(p, einheitCent),
    einheitCent,
    verteilung: p.umlageschluessel ? verteilungText(p.umlageschluessel, p.anteil, art, angaben) : (p.schluessel ?? ""),
    mietzeit: mietzeitText(p),
  };
}

/** Zeilen der Aufstellung für den Mieter (Regel 3) in gegebener Reihenfolge. */
export function aufstellung(posten: readonly AufstellungsPosten[], art?: string | null): AufstellungsZeile[] {
  return posten.filter((p) => p.umlagefaehig).map((p) => aufstellungsZeile(p, art));
}

/** Decimal (Prisma) oder Zahl → Bruch, null wenn eine Seite fehlt. */
export function bruchAus(z: { toString(): string } | number | null | undefined, n: { toString(): string } | number | null | undefined): Bruch | null {
  if (z === null || z === undefined || n === null || n === undefined) return null;
  const zaehler = Number(z.toString());
  const nenner = Number(n.toString());
  if (!Number.isFinite(zaehler) || !Number.isFinite(nenner) || nenner <= 0) return null;
  return { zaehler, nenner };
}
