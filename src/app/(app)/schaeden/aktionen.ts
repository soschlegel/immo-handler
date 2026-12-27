"use server";

// Server Actions der Schäden (Paket „schaeden“). Rechte prüfen die Dienste; der Ort steht nach dem Anlegen fest.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { BELEG_DATEI_FELD, MELDUNG_BELEG_VORHANDEN } from "@/server/dienste/beleg-buchung";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { aendereSchaden, legeSchadenAn, loescheSchaden, type SchadenTeile } from "@/server/dienste/schaeden";
import {
  legeSchadenAufgabeAn,
  legeSchadenBuchungAn,
  legeSchadenDokumentAn,
  loeseSchadenBuchung,
  loeseSchadenDokument,
  verknuepfeSchadenBuchung,
  verknuepfeSchadenDokument,
} from "@/server/dienste/schaeden-bezuege";
import { entferneSchadenFoto, fuegeSchadenFotosHinzu } from "@/server/dienste/schaeden-fotos";
import { erzeugeHandwerkerauftrag, erzeugeTerminankuendigung } from "@/server/dienste/schaeden-schreiben";
import { einsetzerAusFormular } from "@/server/dienste/unterschrift-einsetzen";
import { vorauszahlungsHinweise } from "@/server/dienste/versand-mietzeit";
import { dateienAus } from "@/server/formular-dateien";

export async function legeSchadenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeSchadenAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/schaeden/${a.wert.id}`);
}

const teil = async (daten: FormData, name: keyof SchadenTeile) =>
  ergebnis(await fuehreAus((akteur) => aendereSchaden(akteur, text(daten, "id"), text(daten, "baseVersion"), { [name]: formularDaten(daten) })));

export async function aendereSchadenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return teil(daten, "stammdaten");
}
export async function trageVerlaufEinAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return teil(daten, "verlauf");
}
export async function setzeVorgangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return teil(daten, "vorgang");
}
export async function setzeKostentraegerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return teil(daten, "kostentraeger");
}
export async function setzeVersicherungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return teil(daten, "versicherung");
}

export async function loescheSchadenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheSchaden(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/schaeden");
}

export async function fuegeSchadenFotosHinzuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => fuegeSchadenFotosHinzu(akteur, text(daten, "id"), dateienAus(daten, "fotos"))));
}
export async function entferneSchadenFotoAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneSchadenFoto(akteur, text(daten, "id"))));
}

export async function legeSchadenDokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => legeSchadenDokumentAn(akteur, text(daten, "schadenId"), formularDaten(daten), await alsEineDatei(akteur, dateienAus(daten, "datei"), { titel: text(daten, "titel") }))),
  );
}
export async function verknuepfeSchadenDokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verknuepfeSchadenDokument(akteur, text(daten, "schadenId"), text(daten, "dokumentId"), formularDaten(daten))));
}
export async function loeseSchadenDokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseSchadenDokument(akteur, text(daten, "schadenId"), text(daten, "dokumentId"))));
}

const belegDatei = (akteur: Akteur, daten: FormData) => alsEineDatei(akteur, dateienAus(daten, BELEG_DATEI_FELD), { feld: BELEG_DATEI_FELD, titel: text(daten, "beschreibung") });

export async function legeSchadenBuchungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (akteur) => {
      const w = await legeSchadenBuchungAn(akteur, text(daten, "schadenId"), formularDaten(daten), await belegDatei(akteur, daten));
      return { ...w, hinweise: await vorauszahlungsHinweise(akteur, [w.buchung.id]) };
    }),
    (w) => [...(w.vorhanden ? [MELDUNG_BELEG_VORHANDEN] : []), ...w.hinweise.map((h) => `Gespeichert. ${h}`)].join(" ") || undefined,
  );
}
export async function verknuepfeSchadenBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verknuepfeSchadenBuchung(akteur, text(daten, "schadenId"), text(daten, "buchungId"), formularDaten(daten))));
}
export async function loeseSchadenBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseSchadenBuchung(akteur, text(daten, "schadenId"), text(daten, "buchungId"))));
}

export async function legeSchadenAufgabeAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeSchadenAufgabeAn(akteur, text(daten, "schadenId"), formularDaten(daten))));
}

export async function erzeugeHandwerkerauftragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = { ...formularDaten(daten), fotoIds: daten.getAll("fotoIds").filter((w): w is string => typeof w === "string"), mieterNennen: daten.getAll("mieterNennen").includes("ja") };
  return ergebnis(await fuehreAus((akteur) => erzeugeHandwerkerauftrag(akteur, text(daten, "id"), eingabe, einsetzerAusFormular(akteur, daten))));
}
export async function erzeugeTerminankuendigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeTerminankuendigung(akteur, text(daten, "id"), formularDaten(daten), einsetzerAusFormular(akteur, daten))));
}
