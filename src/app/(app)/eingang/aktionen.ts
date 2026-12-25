"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { bucheEingangAlsBeleg, MELDUNG_BELEG_VORHANDEN } from "@/server/dienste/beleg-buchung";
import { verwerfeEingang } from "@/server/dienste/eingang";
import { ordneEingangZu, ZUSCHNITT_FELD } from "@/server/dienste/eingang-zuordnen";
import type { HochgeladeneDatei } from "@/server/dienste/dokumente";
import { fuegeEingangZusammen } from "@/server/dienste/fotos-dokument";
import { dateienAus } from "@/server/formular-dateien";

/** Paket „nacharbeit8“: vom Browser zugeschnittenes Bild; fehlt es, wird das Bild des Eintrags abgelegt. */
async function zuschnitt(daten: FormData, feld = ZUSCHNITT_FELD): Promise<HochgeladeneDatei | null> {
  const q = dateienAus(daten, feld).find((x) => x.groesse > 0);
  return q ? { name: q.name, inhalt: await q.lese() } : null;
}

/** Zuordnen: Ort, Titel, Kategorie, Datum, Rolle (bei Abrechnung) → Dokument; der Eintrag verschwindet. */
export async function ordneZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus(async (akteur) => ordneEingangZu(akteur, text(daten, "id"), formularDaten(daten), await zuschnitt(daten))));
}

export async function verwerfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verwerfeEingang(akteur, text(daten, "id"))));
}

/** Paket „fotos“: gewählte Fotos (Feld `ids`, in Reihenfolge) werden ein PDF-Eintrag, die einzelnen verschwinden. */
export async function fuegeZusammenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ids = daten.getAll("ids").filter((x): x is string => typeof x === "string" && x !== "");
  const zuschnitte = new Map<string, HochgeladeneDatei>();
  for (const id of ids) {
    const z = await zuschnitt(daten, `${ZUSCHNITT_FELD}:${id}`);
    if (z) zuschnitte.set(id, z);
  }
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => fuegeEingangZusammen(akteur, ids, { titel: text(daten, "titel") }, zuschnitte)),
    (w) => `Ein PDF mit ${w.seiten} Seiten liegt im Eingang`,
  );
}

/** Paket „beleg“: „Als Beleg buchen“ – Ort und Buchungsfelder; Dokument und Buchung entstehen zusammen, der Eintrag verschwindet. */
export async function bucheAlsBelegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (akteur) => bucheEingangAlsBeleg(akteur, text(daten, "id"), formularDaten(daten), await zuschnitt(daten))),
    (w) => (w.vorhanden ? MELDUNG_BELEG_VORHANDEN : undefined),
  );
}
