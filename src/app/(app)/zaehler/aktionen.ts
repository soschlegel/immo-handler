"use server";

// Server Actions für Zähler und Zählerstände. Rechte prüfen die Dienste; der Ort eines Zählers kommt beim Anlegen
// aus dem Formular (`ort` = „wohnung:id“ bzw. „wohnobjekt:id“) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereZaehler, legeZaehlerAn, loescheZaehler } from "@/server/dienste/zaehler";
import { loescheZaehlerstand } from "@/server/dienste/zaehlerstaende";
import { aendereZaehlerstandMitFoto, FOTO_FELD, legeZaehlerstandMitFotoAn } from "@/server/dienste/zaehlerstand-foto";

// Paket „kaution“: mit einer Datei im Feld „foto“ entsteht das Foto der Ablesung in derselben Aktion.
async function fotoDatei(daten: FormData) {
  const feld = daten.get(FOTO_FELD);
  return feld instanceof File && feld.size > 0 ? { name: feld.name, inhalt: new Uint8Array(await feld.arrayBuffer()) } : null;
}

export async function legeZaehlerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeZaehlerAn(akteur, formularDaten(daten))));
}

export async function aendereZaehlerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereZaehler(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheZaehlerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheZaehler(akteur, text(daten, "id"))));
}

export async function legeZaehlerstandAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const datei = await fotoDatei(daten);
  return ergebnis(await fuehreAus((akteur) => legeZaehlerstandMitFotoAn(akteur, text(daten, "zaehlerId"), formularDaten(daten), datei)));
}

export async function aendereZaehlerstandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => {
      const datei = await fotoDatei(daten);
      const felder = formularDaten(daten);
      // „Foto entfernen“: der Verweis fällt weg, das Dokument bleibt unter den Dokumenten des Orts
      if (!datei && felder.fotoEntfernen === "ja") felder.dokumentId = "";
      return aendereZaehlerstandMitFoto(akteur, text(daten, "id"), text(daten, "baseVersion"), felder, datei);
    }),
  );
}

export async function loescheZaehlerstandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheZaehlerstand(akteur, text(daten, "id"))));
}
