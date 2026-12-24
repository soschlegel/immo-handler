"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { bucheEingangAlsBeleg, MELDUNG_BELEG_VORHANDEN } from "@/server/dienste/beleg-buchung";
import { ordneEingangZu, verwerfeEingang } from "@/server/dienste/eingang";
import { fuegeEingangZusammen } from "@/server/dienste/fotos-dokument";

/** Zuordnen: Ort, Titel, Kategorie, Datum, Rolle (bei Abrechnung) → Dokument; der Eintrag verschwindet. */
export async function ordneZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ordneEingangZu(akteur, text(daten, "id"), formularDaten(daten))));
}

export async function verwerfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verwerfeEingang(akteur, text(daten, "id"))));
}

/** Paket „fotos“: gewählte Fotos (Feld `ids`, in Reihenfolge) werden ein PDF-Eintrag, die einzelnen verschwinden. */
export async function fuegeZusammenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ids = daten.getAll("ids").filter((x): x is string => typeof x === "string" && x !== "");
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => fuegeEingangZusammen(akteur, ids, { titel: text(daten, "titel") })),
    (w) => `Ein PDF mit ${w.seiten} Seiten liegt im Eingang`,
  );
}

/** Paket „beleg“: „Als Beleg buchen“ – Ort und Buchungsfelder; Dokument und Buchung entstehen zusammen, der Eintrag verschwindet. */
export async function bucheAlsBelegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => bucheEingangAlsBeleg(akteur, text(daten, "id"), formularDaten(daten))),
    (w) => (w.vorhanden ? MELDUNG_BELEG_VORHANDEN : undefined),
  );
}
