"use server";

// Server Actions der Übergabeprotokolle. Rechte und Unveränderlichkeit prüfen die Dienste (Aufnahme nur ab EDITOR
// über die Web-Sitzung; abgeschlossen für alle unveränderlich). Die Aufnahme ruft die Aktionen direkt auf und bekommt
// die neue Version zurück, damit jeder Schritt sofort speichert.

import { redirect } from "next/navigation";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import type { AktionsErgebnis } from "@/components/formular/typen";
import type { AufnahmeErgebnis } from "@/components/uebergabe/typen";
import { formularDaten } from "@/lib/formular-daten";
import { fuehreAus, text, type Ausgang } from "@/server/aktion";
import { entferneUebergabeFoto, fuegeUebergabeFotoHinzu, setzeUnterschrift } from "@/server/dienste/uebergabe-dateien";
import { erzeugeUebergabePdf } from "@/server/dienste/uebergabe-pdf";
import {
  aendereUebergabeprotokoll,
  legeUebergabeprotokollAn,
  loescheUebergabeprotokoll,
  schliesseUebergabeAb,
  verwerfeUebergabeEntwurf,
} from "@/server/dienste/uebergabeprotokolle";
import { legeZaehlerAn } from "@/server/dienste/zaehler";

function alsAufnahme<T>(a: Ausgang<{ version: number; unterschriftenZurueckgesetzt?: boolean; wert?: T }>): AufnahmeErgebnis<T> {
  if (a.ok) return { ok: true, ...a.wert };
  const e = a.ergebnis.status === "fehler" ? a.ergebnis : { meldung: "Das hat nicht geklappt.", feldFehler: undefined };
  return { ok: false, meldung: e.meldung, feldFehler: e.feldFehler };
}

/** „Protokoll aufnehmen“ am Mietverhältnis: legt einen Entwurf an und öffnet die Aufnahme. */
export async function legeUebergabeAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeUebergabeprotokollAn(akteur, text(daten, "mietverhaeltnisId"), formularDaten(daten)));
  if (a.ok) redirect(`/uebergaben/${a.wert.id}`);
  return a.ergebnis;
}

/** Speichert Teile eines Entwurfs (Angaben, Zähler, Schlüssel, Räume). */
export async function speichereUebergabeAktion(id: string, baseVersion: number, eingabe: Record<string, unknown>): Promise<AufnahmeErgebnis> {
  return alsAufnahme(await fuehreAus((akteur) => aendereUebergabeprotokoll(akteur, id, baseVersion, eingabe)));
}

/** Ein Foto hochladen (FormData: id, datei, raumIndex, beschriftung); je Foto ein Aufruf. */
export async function ladeUebergabeFotoHochAktion(daten: FormData): Promise<AufnahmeErgebnis<{ id: string; raumIndex: number | null; beschriftung: string | null }>> {
  const datei = daten.get("datei");
  const hochgeladen = datei instanceof File ? { name: datei.name, inhalt: new Uint8Array(await datei.arrayBuffer()) } : null;
  return alsAufnahme(
    await fuehreAus(async (akteur) => {
      const r = await fuegeUebergabeFotoHinzu(akteur, text(daten, "id"), hochgeladen, {
        raumIndex: text(daten, "raumIndex"),
        beschriftung: text(daten, "beschriftung"),
      });
      return { version: r.version, unterschriftenZurueckgesetzt: r.unterschriftenZurueckgesetzt, wert: { id: r.foto.id, raumIndex: r.foto.raumIndex, beschriftung: r.foto.beschriftung } };
    }),
  );
}

export async function entferneUebergabeFotoAktion(fotoId: string): Promise<AufnahmeErgebnis> {
  return alsAufnahme(await fuehreAus((akteur) => entferneUebergabeFoto(akteur, fotoId)));
}

/** Unterschrift (PNG als Data-URL) mit Namen setzen; `bild: null` entfernt sie, ohne `bild` nur den Namen ändern. */
export async function setzeUnterschriftAktion(
  id: string,
  baseVersion: number,
  eingabe: { rolle: string; name: string; bild?: string | null },
): Promise<AufnahmeErgebnis> {
  return alsAufnahme(await fuehreAus((akteur) => setzeUnterschrift(akteur, id, baseVersion, eingabe)));
}

/** Zähler direkt in der Aufnahme anlegen (an der Wohnung des Mietverhältnisses). */
export async function legeZaehlerInAufnahmeAnAktion(
  wohnungId: string,
  eingabe: { art: string; nummer: string; lage: string },
): Promise<AufnahmeErgebnis<{ id: string; art: string; nummer: string; einheit: string; lage: string | null }>> {
  return alsAufnahme(
    await fuehreAus(async (akteur) => {
      const z = await legeZaehlerAn(akteur, { ...eingabe, wohnungId });
      return { version: 0, wert: { id: z.id, art: z.art, nummer: z.nummer, einheit: z.einheit, lage: z.lage } };
    }),
  );
}

/**
 * Abschließen (nach Rückfrage in der Oberfläche); `papier`: Unterschriften liegen auf Papier vor (Hinweis, Datum,
 * optional Dokument-Id des Scans) statt gezeichneter Unterschriften.
 */
export async function schliesseUebergabeAbAktion(
  id: string,
  baseVersion: number,
  papier?: { hinweis: string; am: string; dokumentId: string } | null,
): Promise<AufnahmeErgebnis> {
  return alsAufnahme(await fuehreAus(async (akteur) => ({ version: (await schliesseUebergabeAb(akteur, id, baseVersion, papier ?? undefined)).version })));
}

/** Entwurf verwerfen (ab EDITOR); danach zurück zum Mietverhältnis. */
export async function verwerfeUebergabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeUebergabeEntwurf(akteur, text(daten, "id")));
  if (a.ok) redirect(mvAbschnittHref(a.wert.mietverhaeltnisId, "uebergaben"));
  return a.ergebnis;
}

/** PDF für ein abgeschlossenes Protokoll ohne PDF erzeugen (ab EDITOR, Web-Sitzung); danach die Seite neu laden. */
export async function erzeugeUebergabePdfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const id = text(daten, "id");
  const a = await fuehreAus((akteur) => erzeugeUebergabePdf(akteur, id));
  if (a.ok) redirect(`/uebergaben/${id}`);
  return a.ergebnis;
}

/** Abgeschlossenes Protokoll löschen (nur ADMIN, mit Rückfrage); danach zurück zum Mietverhältnis. */
export async function loescheUebergabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheUebergabeprotokoll(akteur, text(daten, "id")));
  if (a.ok) redirect(mvAbschnittHref(a.wert.mietverhaeltnisId, "uebergaben"));
  return a.ergebnis;
}
