"use server";

// Server Actions des Reiters „Exposé“ an der Einheit (Paket „Exposé“). Rechte prüfen die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereDokument, holeDokument } from "@/server/dienste/dokumente";
import { aendereEnergieausweis, legeEnergieausweisAn, loescheEnergieausweis } from "@/server/dienste/energieausweise";
import { entferneExposeDatei, erzeugeExposePdf, fuegeExposeDateiHinzu, speichereExpose } from "@/server/dienste/expose";
import { datumZuEingabe } from "@/lib/datum";

/** Ergebnis für die Galerie (ohne Formular): ok oder Meldung. */
export type GalerieErgebnis<T = undefined> = { ok: true; wert?: T } | { ok: false; meldung: string };

function alsGalerie<T>(a: Awaited<ReturnType<typeof fuehreAus<T>>>): GalerieErgebnis<T> {
  if (a.ok) return { ok: true, wert: a.wert };
  const e = a.ergebnis;
  const meldung = e.status === "fehler" ? [e.meldung, ...Object.values(e.feldFehler ?? {})].filter(Boolean).join(" ") : "Das hat nicht geklappt.";
  return { ok: false, meldung };
}

/** Angaben fürs Exposé (Formular): `id` = Einheit, `baseVersion` 0 legt an. */
export async function speichereExposeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const { id, baseVersion, ...eingabe } = formularDaten(daten);
  return ergebnis(await fuehreAus((akteur) => speichereExpose(akteur, String(id), String(baseVersion), eingabe)));
}

/** Reihenfolge, Titelbild oder gewählter Grundriss. */
export async function ordneExposeAktion(
  wohnungId: string,
  baseVersion: number,
  eingabe: { fotoReihenfolge?: string[]; titelbildId?: string; grundrissId?: string },
): Promise<GalerieErgebnis> {
  return alsGalerie(await fuehreAus(async (akteur) => void (await speichereExpose(akteur, wohnungId, baseVersion, eingabe))));
}

/** Ein Foto bzw. einen Grundriss hochladen (FormData: wohnungId, kategorie, datei); je Datei ein Aufruf. */
export async function ladeExposeDateiHochAktion(daten: FormData): Promise<GalerieErgebnis> {
  const datei = daten.get("datei");
  const hochgeladen = datei instanceof File ? { name: datei.name, inhalt: new Uint8Array(await datei.arrayBuffer()) } : null;
  const kategorie = text(daten, "kategorie") === "GRUNDRISS" ? "GRUNDRISS" : "FOTO";
  return alsGalerie(await fuehreAus(async (akteur) => void (await fuegeExposeDateiHinzu(akteur, text(daten, "wohnungId"), kategorie, hochgeladen))));
}

/** Foto oder Grundriss entfernen (Rückfrage-Dialog: wohnungId, id). */
export async function entferneExposeDateiFormAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneExposeDatei(akteur, text(daten, "wohnungId"), text(daten, "id"))));
}

/** Bildunterschrift eines Fotos = Titel des Dokuments (Kategorie, Datum und Notiz bleiben). */
export async function beschrifteFotoAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => {
      const d = await holeDokument(akteur, text(daten, "id"));
      return aendereDokument(akteur, d.id, text(daten, "baseVersion"), {
        titel: text(daten, "titel"),
        kategorie: d.kategorie,
        datum: datumZuEingabe(d.datum),
        notiz: d.notiz,
      });
    }),
  );
}

/** Exposé als PDF erzeugen; liefert die Id des Dokuments zum Herunterladen. */
export async function erzeugeExposeAktion(wohnungId: string): Promise<GalerieErgebnis<{ dokumentId: string }>> {
  return alsGalerie(await fuehreAus(async (akteur) => ({ dokumentId: (await erzeugeExposePdf(akteur, wohnungId)).dokumentId })));
}

/** Energieausweis anlegen: `wohnobjektId` oder (Haus) `wohnungId` im Formular. */
export async function legeEnergieausweisAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeEnergieausweisAn(akteur, formularDaten(daten))));
}

export async function aendereEnergieausweisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereEnergieausweis(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheEnergieausweisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheEnergieausweis(akteur, text(daten, "id"))));
}
