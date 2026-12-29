"use server";

// Server Actions der Kontakte (Adressbuch, Kontaktkarte, Wohnobjekt, Mietverhältnis). Rechte prüft der Dienst.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { moeglicheDubletten } from "@/server/dienste/kontakt-dubletten";
import { loeseKontaktVonObjekt, ordneKontaktZu, setzeKontaktFreigabe, setzeKontaktFuerAlle } from "@/server/dienste/kontakt-objekte";
import { fuehreKontakteZusammen } from "@/server/dienste/kontakt-zusammenfuehren";
import { aendereKontakt, legeKontaktAn, leseKontaktZiel, loescheKontakt } from "@/server/dienste/kontakte";

const DUBLETTEN_MELDUNG = "Diesen Kontakt gibt es vielleicht schon. Bitte unten wählen.";

/**
 * Anlegen in zwei Schritten: Passt ein vorhandener Kontakt, kommt erst der Hinweis (Feld `dublette`, siehe
 * `KontaktDialog`); beim zweiten Absenden steht dort „neu“ oder die Id des vorhandenen, der dann dem Objekt zugeordnet wird.
 */
export async function legeKontaktAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = formularDaten(daten);
  const wahl = text(daten, "dublette");
  const ausgang = await fuehreAus(async (akteur) => {
    if (wahl && wahl !== "neu") {
      const ziel = leseKontaktZiel(eingabe);
      const objekt = ziel.art === "objekte" ? (ziel.ids[0] ?? "") : "";
      await ordneKontaktZu(akteur, wahl, objekt);
      return { zugeordnet: true, dubletten: [] };
    }
    const dubletten = wahl === "neu" ? [] : await moeglicheDubletten(akteur, eingabe);
    if (dubletten.length === 0) await legeKontaktAn(akteur, eingabe);
    return { zugeordnet: false, dubletten };
  });
  if (ausgang.ok && ausgang.wert.dubletten.length > 0) {
    return { status: "fehler", meldung: DUBLETTEN_MELDUNG, feldFehler: { dubletten: JSON.stringify(ausgang.wert.dubletten) } };
  }
  return ergebnisMitHinweis(ausgang, (w) => (w.zugeordnet ? "Vorhandenen Kontakt zugeordnet" : undefined));
}

export async function aendereKontaktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereKontakt(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheKontaktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheKontakt(akteur, text(daten, "id"))));
}

/** Von der Kontaktkarte aus: Die Seite gibt es danach nicht mehr. */
export async function loescheKontaktUndZurueckAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ausgang = await fuehreAus((akteur) => loescheKontakt(akteur, text(daten, "id")));
  if (ausgang.ok) redirect("/kontakte");
  return ergebnis(ausgang);
}

/** Führt den anderen Kontakt in diesem zusammen (Vorschau unter `/kontakte/[id]/zusammenfuehren`) und zeigt den bleibenden. */
export async function fuehreKontakteZusammenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const id = text(daten, "id");
  const ausgang = await fuehreAus((akteur) => fuehreKontakteZusammen(akteur, id, text(daten, "andereId"), { bleibt: text(daten, "baseVersion"), weg: text(daten, "andereVersion") }));
  if (ausgang.ok) redirect(`/kontakte/${id}`);
  return ergebnis(ausgang);
}

export async function ordneKontaktZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ordneKontaktZu(akteur, text(daten, "id"), text(daten, "wohnobjektId"), formularDaten(daten))));
}

export async function loeseKontaktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseKontaktVonObjekt(akteur, text(daten, "id"), text(daten, "wohnobjektId"))));
}

export async function setzeKontaktFuerAlleAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeKontaktFuerAlle(akteur, text(daten, "id"), formularDaten(daten))));
}

export async function setzeKontaktFreigabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeKontaktFreigabe(akteur, text(daten, "id"), text(daten, "wohnobjektId"), formularDaten(daten))));
}
