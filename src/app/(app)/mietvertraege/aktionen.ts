"use server";

// Server Actions für Mietvertragsentwürfe. Rechte prüfen die Dienste (ab EDITOR, nur Web-Sitzung).

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  aendereMietvertragsentwurf,
  erzeugeMietvertrag,
  kopiereMietvertragsentwurf,
  legeMietvertragsentwurfAn,
  verwerfeMietvertragsentwurf,
} from "@/server/dienste/mietvertraege";
import { aendereVertragsdokument, haengeVertragsdokumentAn, loeseVertragsdokument, setzeUnterschriftErinnerung } from "@/server/dienste/vertragsdokumente";
import { formularDaten } from "@/lib/formular-daten";

/** Neuer Entwurf am Mietverhältnis; öffnet danach das Formular. */
export async function legeMietvertragsentwurfAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeMietvertragsentwurfAn(akteur, text(daten, "mietverhaeltnisId")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietvertraege/${a.wert.id}`);
}

export type SpeichernErgebnis = AktionsErgebnis | { status: "gespeichert"; version: number; zeitpunkt: number };

/** Zwischenspeichern (auch unvollständig). Liefert die neue Version für das nächste Speichern. */
export async function speichereMietvertragsentwurfAktion(id: string, baseVersion: number, angaben: string): Promise<SpeichernErgebnis> {
  const a = await fuehreAus((akteur) => aendereMietvertragsentwurf(akteur, id, baseVersion, { angaben }));
  if (!a.ok) return a.ergebnis;
  return { status: "gespeichert", version: a.wert.version, zeitpunkt: Date.now() };
}

/** Erzeugt den Vertrag aus dem gespeicherten Stand. */
export async function erzeugeMietvertragAktion(id: string, baseVersion: number, trotzUnterschrift = false): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeMietvertrag(akteur, id, baseVersion, { trotzUnterschrift })));
}

export async function kopiereMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => kopiereMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietvertraege/${a.wert.id}`);
}

export async function verwerfeMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietverhaeltnisse/${a.wert.mietverhaeltnisId}`);
}

// Paket „vertrag“: unterschriebenes Exemplar, Nachträge und Anlagen, Erinnerung abschalten.

/** Datei aus „datei“ (hochladen oder fotografieren); Ankreuzfelder über alle Werte (das versteckte „nein“ steht vorweg). */
function vertragsdokumentEingabe(daten: FormData) {
  const roh = formularDaten(daten);
  const quelle = text(daten, "quelle");
  return {
    ...roh,
    vermieterUnterschrieben: daten.getAll("vermieterUnterschrieben").includes("ja"),
    mieterUnterschrieben: daten.getAll("mieterUnterschrieben").includes("ja"),
    dokumentId: quelle === "dokument" ? roh.dokumentId : null,
  };
}

async function dateiAus(daten: FormData) {
  if (text(daten, "quelle") !== "datei") return null;
  const feld = daten.get("datei");
  return feld instanceof File && feld.size > 0 ? { name: feld.name, inhalt: new Uint8Array(await feld.arrayBuffer()) } : null;
}

export async function haengeVertragsdokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const datei = await dateiAus(daten);
  return ergebnis(await fuehreAus((akteur) => haengeVertragsdokumentAn(akteur, vertragsdokumentEingabe(daten), datei)));
}

export async function aendereVertragsdokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const datei = await dateiAus(daten);
  return ergebnis(
    await fuehreAus((akteur) => aendereVertragsdokument(akteur, text(daten, "id"), text(daten, "baseVersion"), vertragsdokumentEingabe(daten), datei)),
  );
}

export async function loeseVertragsdokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseVertragsdokument(akteur, text(daten, "id"))));
}

export async function setzeUnterschriftErinnerungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeUnterschriftErinnerung(akteur, text(daten, "id"), text(daten, "aus") === "ja")));
}
