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
// Beispiel: Müllabfuhr 1.200,00 € · Wohnfläche 60,00 m² von 200,00 m² · 275/365 Tage → 271,23 €.

import { euroText } from "@/lib/geld";
import { AUFTEILUNG_TEXT, kostenartText, type Aufteilung } from "./kostenarten";
import { anteilText, bruchProzentText, SCHLUESSEL_TEXT, type Bruch, type Umlageschluessel } from "./schluessel";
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
}

/**
 * Zeitanteil als Text, z. B. „275/365 Tage“, „Gradtage 550,0 ‰ von 1.000,0 ‰“, „Verbrauch 47,500 von 60,000“. Beim
 * Schlüssel „Personen“ sind die Gewichte Personentage (Paket „schreiben“: vorher stand dort „Tage“).
 */
export function zeitText(aufteilung: Aufteilung | null, zeit: Bruch | null, schluessel?: Umlageschluessel | null): string {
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
      return `Verbrauch ${bruchProzentText(zeit)}`;
    case "GANZ":
      return "ganz";
  }
}

export function aufstellungsZeile(p: AufstellungsPosten): AufstellungsZeile {
  const strukturiert = p.umlageschluessel !== null && p.gesamtbetragCent !== null;
  const schluessel = p.umlageschluessel ? SCHLUESSEL_TEXT[p.umlageschluessel] : (p.schluessel ?? "");
  const anteil = p.umlageschluessel ? anteilText(p.umlageschluessel, p.anteil) : "";
  const zeit = zeitText(p.aufteilung, p.zeit, p.umlageschluessel);
  const teile = strukturiert
    ? [
        euroText(p.gesamtbetragCent!),
        p.anteil && p.anteil.zaehler !== p.anteil.nenner ? `× ${anteil} (${bruchProzentText(p.anteil)})` : null,
        p.zeit && p.zeit.zaehler !== p.zeit.nenner
          ? p.aufteilung === "ZAEHLER"
            ? `× ${zeit} (${AUFTEILUNG_TEXT.ZAEHLER})`
            : `× ${zeit} (${bruchProzentText(p.zeit)}, ${p.umlageschluessel === "PERSONEN" && p.aufteilung === "TAGE" ? "nach Personentagen" : AUFTEILUNG_TEXT[p.aufteilung ?? "TAGE"]})`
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
  };
}

/** Zeilen der Aufstellung für den Mieter (Regel 3) in gegebener Reihenfolge. */
export function aufstellung(posten: readonly AufstellungsPosten[]): AufstellungsZeile[] {
  return posten.filter((p) => p.umlagefaehig).map(aufstellungsZeile);
}

/** Decimal (Prisma) oder Zahl → Bruch, null wenn eine Seite fehlt. */
export function bruchAus(z: { toString(): string } | number | null | undefined, n: { toString(): string } | number | null | undefined): Bruch | null {
  if (z === null || z === undefined || n === null || n === undefined) return null;
  const zaehler = Number(z.toString());
  const nenner = Number(n.toString());
  if (!Number.isFinite(zaehler) || !Number.isFinite(nenner) || nenner <= 0) return null;
  return { zaehler, nenner };
}
