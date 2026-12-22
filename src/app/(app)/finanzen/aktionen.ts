"use server";

// Server Actions der Finanzen (Darlehen, Grundsteuer, Buchungen). Rechte prüfen die Dienste; der Ort kommt beim
// Anlegen aus dem Formular (`ort` bzw. versteckte Felder) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereBuchung, legeBuchungAn, loescheBuchung, setzeVerteilungsRest } from "@/server/dienste/buchungen";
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

export async function legeBuchungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeBuchungAn(akteur, formularDaten(daten))));
}

export async function aendereBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereBuchung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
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
  return ergebnis(await fuehreAus((akteur) => setzeVerteilungsRest(akteur, text(daten, "id"), text(daten, "baseVersion"), jahr ? Number(jahr) : null)));
}
