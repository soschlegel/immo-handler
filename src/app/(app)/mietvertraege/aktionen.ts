"use server";

// Server Actions für Mietvertragsentwürfe. Rechte prüfen die Dienste (ab EDITOR, nur Web-Sitzung).

import { redirect } from "next/navigation";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import type { AktionsErgebnis } from "@/components/formular/typen";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import {
  aendereMietvertragsentwurf,
  erzeugeMietvertrag,
  kopiereMietvertragsentwurf,
  legeMietvertragsentwurfAn,
  verwerfeMietvertragsentwurf,
} from "@/server/dienste/mietvertraege";
import { einsetzerAusWerten } from "@/server/dienste/unterschrift-einsetzen";
import { aendereVertragsdokument, haengeVertragsdokumentAn, loeseVertragsdokument, setzeUnterschriftErinnerung } from "@/server/dienste/vertragsdokumente";
import { dateienAus } from "@/server/formular-dateien";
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

export type ErzeugenErgebnis = AktionsErgebnis | { status: "erzeugt"; dokumentId: string };

/** Erzeugt den Vertrag aus dem gespeicherten Stand und nennt das PDF, das danach aufgeht; `unterschrift`: Haken aus der Rückfrage (Paket „vertragpdf“). */
export async function erzeugeMietvertragAktion(id: string, baseVersion: number, trotzUnterschrift = false, haushaltsstromCent: number | null = null, unterschrift: Record<string, unknown> = {}): Promise<ErzeugenErgebnis> {
  const a = await fuehreAus((akteur) => erzeugeMietvertrag(akteur, id, baseVersion, { trotzUnterschrift, haushaltsstromCent }, einsetzerAusWerten(akteur, unterschrift)));
  return a.ok ? { status: "erzeugt", dokumentId: a.wert.dokumentId } : a.ergebnis;
}

export async function kopiereMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => kopiereMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietvertraege/${a.wert.id}`);
}

export async function verwerfeMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(mvAbschnittHref(a.wert.mietverhaeltnisId, "mietvertrag"));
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

/** Die Datei aus „datei“; mehrere Fotos werden zu einem PDF (Paket „fotos“). */
async function dateiAus(akteur: Akteur, daten: FormData) {
  if (text(daten, "quelle") !== "datei") return null;
  return alsEineDatei(akteur, dateienAus(daten, "datei"), { titel: text(daten, "bezeichnung") || `${text(daten, "aufhebungsvertragId") ? "Aufhebungsvertrag" : "Mietvertrag"} unterschrieben` });
}

export async function haengeVertragsdokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus(async (akteur) => haengeVertragsdokumentAn(akteur, vertragsdokumentEingabe(daten), await dateiAus(akteur, daten))));
}

export async function aendereVertragsdokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) =>
      aendereVertragsdokument(akteur, text(daten, "id"), text(daten, "baseVersion"), vertragsdokumentEingabe(daten), await dateiAus(akteur, daten)),
    ),
  );
}

export async function loeseVertragsdokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseVertragsdokument(akteur, text(daten, "id"))));
}

export async function setzeUnterschriftErinnerungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeUnterschriftErinnerung(akteur, text(daten, "id"), text(daten, "aus") === "ja")));
}
