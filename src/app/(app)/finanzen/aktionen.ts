"use server";

// Server Actions der Finanzen (Darlehen, Grundsteuer, Buchungen). Rechte prüfen die Dienste; der Ort kommt beim
// Anlegen aus dem Formular (`ort` bzw. versteckte Felder) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { BELEG_DATEI_FELD, MELDUNG_BELEG_VORHANDEN, aendereBuchungMitBeleg, legeBuchungMitBelegAn } from "@/server/dienste/beleg-buchung";
import { loescheBuchung, setzeVerteilungsRest } from "@/server/dienste/buchungen";
import { aendereAbschreibung, legeAbschreibungAn, loescheAbschreibung } from "@/server/dienste/abschreibungen";
import { setzeRuecklagenplan } from "@/server/dienste/ruecklagenplan";
import { setzeOhneAbschreibung } from "@/server/dienste/ohne-abschreibung";
import { aendereDarlehen, legeDarlehenAn, loescheDarlehen } from "@/server/dienste/darlehen";
import { aendereGrundsteuer, legeGrundsteuerAn, loescheGrundsteuer } from "@/server/dienste/grundsteuer";

export async function legeDarlehenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeDarlehenAn(akteur, formularDaten(daten))));
}

export async function aendereDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereDarlehen(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheDarlehen(akteur, text(daten, "id"))));
}

export async function legeGrundsteuerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeGrundsteuerAn(akteur, formularDaten(daten))));
}

export async function aendereGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereGrundsteuer(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheGrundsteuer(akteur, text(daten, "id"))));
}

// Paket „beleg“: mit einer Datei im Feld „belegDatei“ entsteht der Beleg in derselben Aktion (Dokument am Ort).
async function belegDatei(daten: FormData) {
  const feld = daten.get(BELEG_DATEI_FELD);
  return feld instanceof File && feld.size > 0 ? { name: feld.name, inhalt: new Uint8Array(await feld.arrayBuffer()) } : null;
}

const belegHinweis = (w: { vorhanden: boolean }) => (w.vorhanden ? MELDUNG_BELEG_VORHANDEN : undefined);

export async function legeBuchungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const datei = await belegDatei(daten);
  return ergebnisMitHinweis(await fuehreAus((akteur) => legeBuchungMitBelegAn(akteur, formularDaten(daten), datei)), belegHinweis);
}

export async function aendereBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const datei = await belegDatei(daten);
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => aendereBuchungMitBeleg(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten), datei)),
    belegHinweis,
  );
}

export async function loescheBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheBuchung(akteur, text(daten, "id"))));
}

// Paket „steuer“: Abschreibungsreihen, geplante Zuführung zur Rücklage, „Rest in diesem Jahr ansetzen“

export async function legeAbschreibungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeAbschreibungAn(akteur, formularDaten(daten))));
}

export async function aendereAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereAbschreibung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheAbschreibung(akteur, text(daten, "id"))));
}

export async function setzeRuecklagenplanAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeRuecklagenplan(akteur, text(daten, "wohnungId"), text(daten, "baseVersion"), formularDaten(daten))));
}

// Paket „hinweise“: „Bewusst ohne Abschreibung“ an der Einheit (Abschnitt „Abschreibung (Gebäude)“ und Steuer-Report)
export async function setzeOhneAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeOhneAbschreibung(akteur, text(daten, "wohnungId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function setzeVerteilungsRestAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const jahr = text(daten, "jahr");
  const bestaetigt = daten.getAll("verteilungBestaetigt").includes("ja");
  return ergebnis(await fuehreAus((akteur) => setzeVerteilungsRest(akteur, text(daten, "id"), text(daten, "baseVersion"), jahr ? Number(jahr) : null, bestaetigt)));
}
