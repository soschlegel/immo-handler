"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { bucheEingangAlsBeleg, MELDUNG_BELEG_VORHANDEN } from "@/server/dienste/beleg-buchung";
import { ordneEingangZu, verwerfeEingang } from "@/server/dienste/eingang";

/** Zuordnen: Ort, Titel, Kategorie, Datum, Rolle (bei Abrechnung) → Dokument; der Eintrag verschwindet. */
export async function ordneZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ordneEingangZu(akteur, text(daten, "id"), formularDaten(daten))));
}

export async function verwerfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verwerfeEingang(akteur, text(daten, "id"))));
}

/** Paket „beleg“: „Als Beleg buchen“ – Ort und Buchungsfelder; Dokument und Buchung entstehen zusammen, der Eintrag verschwindet. */
export async function bucheAlsBelegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => bucheEingangAlsBeleg(akteur, text(daten, "id"), formularDaten(daten))),
    (w) => (w.vorhanden ? MELDUNG_BELEG_VORHANDEN : undefined),
  );
}
