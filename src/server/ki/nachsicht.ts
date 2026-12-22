// Nachsichtiges Lesen einer KI-Antwort zur Dokument-Auswertung (Paket „pflege3“). Früher verwarf ein einziges
// überlanges Feld die ganze (bezahlte) Auswertung. Jetzt gilt:
// - Texte werden auf ihre Höchstlänge gekürzt, zu viele Posten abgeschnitten – vermerkt in `hinweise` („gekürzt“).
// - Einzelne ungültige Werte (falscher Typ, unbekannter Aufzählungswert, Posten ohne Bezeichnung) fallen weg
//   (null bzw. ohne den Posten) – ebenfalls vermerkt, wie bei ki/expose-auslesen.ts.
// - Pflicht bleibt: die Antwort ist ein Objekt mit gültiger `art`. Sonst null (Fehler wie bisher).
// Das Ergebnis besteht immer das strenge Schema (kiErgebnisSchema), auch beim späteren Lesen.

import { KI_GRENZEN, kiErgebnisSchema, type KiErgebnis } from "./ergebnis";

const ARTEN = ["HAUSGELD", "NEBENKOSTEN", "SONSTIGES"] as const;
const DOKUMENT_ARTEN = ["HAUSGELDABRECHNUNG", "HEIZKOSTENABRECHNUNG", "ANSCHREIBEN", "BELEG", "SONSTIGES"] as const;
const STEUER = ["HAUSHALTSNAHE_DIENSTLEISTUNG", "HANDWERKERLEISTUNG"] as const;

type Roh = Record<string, unknown>;

function istObjekt(x: unknown): x is Roh {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function aus<T extends string>(liste: readonly T[], x: unknown): T | null {
  return typeof x === "string" && (liste as readonly string[]).includes(x) ? (x as T) : null;
}

/** Liest eine KI-Antwort nachsichtig (siehe Dateikopf); null, wenn Pflichtangaben fehlen. */
export function leseKiAntwortNachsichtig(roh: unknown): KiErgebnis | null {
  if (!istObjekt(roh)) return null;
  const art = aus(ARTEN, roh.art);
  if (!art) return null;
  const gekuerzt: string[] = [];
  const weggelassen: string[] = [];

  const text = (feld: string, x: unknown, max: number): string | null => {
    if (x === null || x === undefined) return null;
    if (typeof x !== "string") {
      weggelassen.push(feld);
      return null;
    }
    if (x.length <= max) return x;
    gekuerzt.push(feld);
    return `${x.slice(0, max - 1)}…`;
  };
  const zahl = (feld: string, x: unknown): number | null => {
    if (x === null || x === undefined) return null;
    if (typeof x === "number" && Number.isFinite(x)) return x;
    weggelassen.push(feld);
    return null;
  };
  const wahl = <T extends string>(feld: string, liste: readonly T[], x: unknown): T | null => {
    if (x === null || x === undefined) return null;
    const w = aus(liste, x);
    if (!w) weggelassen.push(feld);
    return w;
  };

  let jahr: number | null = zahl("jahr", roh.jahr);
  if (jahr !== null && !Number.isInteger(jahr)) {
    weggelassen.push("jahr");
    jahr = null;
  }

  let postenRoh = Array.isArray(roh.posten) ? roh.posten : [];
  if (roh.posten !== undefined && roh.posten !== null && !Array.isArray(roh.posten)) weggelassen.push("posten");
  if (postenRoh.length > KI_GRENZEN.posten) {
    gekuerzt.push(`posten (${postenRoh.length} → ${KI_GRENZEN.posten})`);
    postenRoh = postenRoh.slice(0, KI_GRENZEN.posten);
  }
  let ohneBezeichnung = 0;
  const posten: KiErgebnis["posten"] = [];
  for (const p of postenRoh) {
    if (!istObjekt(p) || typeof p.bezeichnung !== "string") {
      ohneBezeichnung++;
      continue;
    }
    posten.push({
      bezeichnung: text("posten.bezeichnung", p.bezeichnung, KI_GRENZEN.bezeichnung) ?? "",
      betrag: zahl("posten.betrag", p.betrag),
      umlagefaehig: typeof p.umlagefaehig === "boolean" ? p.umlagefaehig : null,
      schluessel: text("posten.schluessel", p.schluessel, KI_GRENZEN.schluessel),
      steuerermaessigung: wahl("posten.steuerermaessigung", STEUER, p.steuerermaessigung),
      lohnanteil: zahl("posten.lohnanteil", p.lohnanteil),
      // Paket „nebenkosten“: nur übernehmen, wenn gültig (1–17); sonst keine Angabe
      ...(p.kostenart !== undefined ? { kostenart: typeof p.kostenart === "number" && Number.isInteger(p.kostenart) && p.kostenart >= 1 && p.kostenart <= 17 ? p.kostenart : null } : {}),
    });
  }
  if (ohneBezeichnung > 0) weggelassen.push(`${ohneBezeichnung} Posten ohne Bezeichnung`);

  const ergebnis: KiErgebnis = {
    art,
    dokumentArt: wahl("dokumentArt", DOKUMENT_ARTEN, roh.dokumentArt),
    titel: text("titel", roh.titel, KI_GRENZEN.titel),
    jahr,
    zeitraumVon: text("zeitraumVon", roh.zeitraumVon, KI_GRENZEN.zeitraum),
    zeitraumBis: text("zeitraumBis", roh.zeitraumBis, KI_GRENZEN.zeitraum),
    absender: text("absender", roh.absender, KI_GRENZEN.absender),
    gesamtbetrag: zahl("gesamtbetrag", roh.gesamtbetrag),
    umlagefaehig: zahl("umlagefaehig", roh.umlagefaehig),
    nichtUmlagefaehig: zahl("nichtUmlagefaehig", roh.nichtUmlagefaehig),
    vorauszahlungen: zahl("vorauszahlungen", roh.vorauszahlungen),
    ergebnis: zahl("ergebnis", roh.ergebnis),
    messdienst: text("messdienst", roh.messdienst, KI_GRENZEN.messdienst),
    co2KostenGesamt: zahl("co2KostenGesamt", roh.co2KostenGesamt),
    co2AnteilVermieterProzent: zahl("co2AnteilVermieterProzent", roh.co2AnteilVermieterProzent),
    co2AnteilVermieterBetrag: zahl("co2AnteilVermieterBetrag", roh.co2AnteilVermieterBetrag),
    // Paket „steuer“: Rücklage nur als Zahl, sonst keine Angabe (mit Vermerk)
    ruecklageZufuehrung: zahl("ruecklageZufuehrung", roh.ruecklageZufuehrung),
    ruecklageEntnahme: zahl("ruecklageEntnahme", roh.ruecklageEntnahme),
    posten,
    hinweise: null,
    zusammenfassung: text("zusammenfassung", roh.zusammenfassung, KI_GRENZEN.zusammenfassung) ?? "",
  };

  // Vermerk an die Hinweise der KI anhängen; diese bei Bedarf auf den verbleibenden Platz kürzen.
  let hinweise: string | null = null;
  if (typeof roh.hinweise === "string") hinweise = roh.hinweise;
  else if (roh.hinweise !== null && roh.hinweise !== undefined) weggelassen.push("hinweise");
  const vermerkFuer = (mitHinweisen: boolean) => {
    const k = mitHinweisen ? [...gekuerzt, "hinweise"] : gekuerzt;
    const teile = [
      k.length > 0 ? `gekürzt: ${[...new Set(k)].join(", ")}` : "",
      weggelassen.length > 0 ? `ungültig, weggelassen: ${[...new Set(weggelassen)].join(", ")}` : "",
    ].filter(Boolean);
    return teile.length > 0 ? `[Hinweis der App: ${teile.join("; ")}.]`.slice(0, 1000) : "";
  };
  let zusatz = vermerkFuer(false);
  const platz = (z: string) => KI_GRENZEN.hinweise - (z ? z.length + 2 : 0);
  if (hinweise !== null && hinweise.length > platz(zusatz)) {
    zusatz = vermerkFuer(true);
    hinweise = `${hinweise.slice(0, platz(zusatz) - 1)}…`;
  }
  ergebnis.hinweise = [hinweise, zusatz].filter((t) => t).join("\n\n") || null;

  const geprueft = kiErgebnisSchema.safeParse(ergebnis);
  return geprueft.success ? geprueft.data : null;
}
