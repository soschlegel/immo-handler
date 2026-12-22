// Umsetzung eines KI-Ergebnisses in einen Vorschlag für die Abrechnung. Reine Funktionen.

import { prozentZuHundertstel } from "@/lib/abrechnung";
import type { AbrechnungsRolle } from "@/lib/abrechnungs-rolle";
import { leseDatum } from "@/lib/datum";
import { kiErgebnisSchema, type KiErgebnis } from "./ergebnis";

const MAX_CENT = 2_000_000_000;

export interface PostenVorschlag {
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: boolean;
  schluessel: string | null;
  /** § 35a EStG als Vorschlag der KI (Paket „Häuser“); null = keine Angabe */
  steuerermaessigung?: "HAUSHALTSNAHE_DIENSTLEISTUNG" | "HANDWERKERLEISTUNG" | null;
  lohnanteilCent?: number | null;
  /** Kostenart nach § 2 BetrKV als Vorschlag der KI (Paket „nebenkosten“); null = keine Angabe */
  kostenart?: number | null;
}

export interface AbrechnungsVorschlag {
  art: "HAUSGELD" | "NEBENKOSTEN" | null;
  /** Von der KI erkannte Rolle des Dokuments (nur Vorschlag, wird nicht still gesetzt). */
  dokumentArt: AbrechnungsRolle | null;
  messdienst: string | null;
  co2KostenCent: number | null;
  /** Prozent mit Punkt und höchstens zwei Nachkommastellen, z. B. „40“ oder „40.5“. */
  co2AnteilVermieterProzent: string | null;
  co2AnteilVermieterCent: number | null;
  /** Paket „steuer“ (nur Hausgeld, Anteil der Einheit, ≥ 0); null = nicht ausgewiesen */
  ruecklageZufuehrungCent?: number | null;
  ruecklageEntnahmeCent?: number | null;
  jahr: number | null;
  zeitraumVon: Date | null;
  zeitraumBis: Date | null;
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  posten: PostenVorschlag[];
  hinweise: string | null;
}

/** Euro (Zahl) → ganze Cent; null bei fehlenden oder unplausiblen Werten. */
export function euroZuCent(euro: number | null | undefined): number | null {
  if (euro === null || euro === undefined || !Number.isFinite(euro)) return null;
  const cent = Math.round(euro * 100);
  return Math.abs(cent) > MAX_CENT ? null : cent;
}

/** Prozent 0–100 → Text mit höchstens zwei Nachkommastellen („40.5“); null bei fehlenden oder unplausiblen Werten. */
export function prozentText(p: number | null | undefined): string | null {
  const hundertstel = prozentZuHundertstel(p ?? null);
  return hundertstel === null ? null : String(hundertstel / 100);
}

function datum(text: string | null): Date | null {
  return text ? leseDatum(text) : null;
}

/** Prüft eine gespeicherte KI-Antwort; null, wenn sie nicht dem Schema entspricht. */
export function leseKiErgebnis(roh: unknown): KiErgebnis | null {
  const ergebnis = kiErgebnisSchema.safeParse(roh);
  return ergebnis.success ? ergebnis.data : null;
}

/** § 35a aus der KI: Lohnanteil nur mit Kennzeichen, nicht negativ und nicht über einem positiven Betrag. */
function steuerAngaben(
  kennzeichen: PostenVorschlag["steuerermaessigung"] | undefined,
  lohnCent: number | null,
  betragCent: number,
): Pick<PostenVorschlag, "steuerermaessigung" | "lohnanteilCent"> {
  if (!kennzeichen) return {};
  const passt = lohnCent !== null && lohnCent >= 0 && (betragCent < 0 || lohnCent <= betragCent);
  return { steuerermaessigung: kennzeichen, lohnanteilCent: passt ? lohnCent : null };
}

export function kiErgebnisZuVorschlag(e: KiErgebnis): AbrechnungsVorschlag {
  const jahr = e.jahr !== null && e.jahr >= 1900 && e.jahr <= 2200 ? e.jahr : null;
  const posten: PostenVorschlag[] = [];
  for (const p of e.posten) {
    const betragCent = euroZuCent(p.betrag);
    const bezeichnung = p.bezeichnung.trim().slice(0, 200);
    if (betragCent === null || !bezeichnung) continue;
    posten.push({
      bezeichnung,
      betragCent,
      umlagefaehig: p.umlagefaehig ?? false,
      schluessel: p.schluessel?.trim().slice(0, 100) || null,
      ...steuerAngaben(p.steuerermaessigung ?? null, euroZuCent(p.lohnanteil ?? null), betragCent),
      ...(p.umlagefaehig && p.kostenart ? { kostenart: p.kostenart } : {}),
    });
  }
  const co2KostenCent = euroZuCent(e.co2KostenGesamt);
  const anteil = euroZuCent(e.co2AnteilVermieterBetrag);
  const abNull = (c: number | null) => (c !== null && c >= 0 ? c : null);
  return {
    art: e.art === "SONSTIGES" ? null : e.art,
    dokumentArt: e.dokumentArt ?? null,
    messdienst: e.messdienst?.trim().slice(0, 100) || null,
    co2KostenCent: co2KostenCent !== null && co2KostenCent >= 0 ? co2KostenCent : null,
    co2AnteilVermieterProzent: prozentText(e.co2AnteilVermieterProzent),
    co2AnteilVermieterCent: anteil !== null && anteil >= 0 ? anteil : null,
    ruecklageZufuehrungCent: abNull(euroZuCent(e.ruecklageZufuehrung)),
    ruecklageEntnahmeCent: abNull(euroZuCent(e.ruecklageEntnahme)),
    jahr,
    zeitraumVon: datum(e.zeitraumVon),
    zeitraumBis: datum(e.zeitraumBis),
    gesamtCent: euroZuCent(e.gesamtbetrag),
    umlagefaehigCent: euroZuCent(e.umlagefaehig),
    nichtUmlagefaehigCent: euroZuCent(e.nichtUmlagefaehig),
    vorauszahlungenCent: euroZuCent(e.vorauszahlungen),
    ergebnisCent: euroZuCent(e.ergebnis),
    posten,
    hinweise: e.hinweise?.trim() || null,
  };
}
