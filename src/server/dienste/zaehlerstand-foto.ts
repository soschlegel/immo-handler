// Zählerstand mit Foto (Paket „kaution“): beim Erfassen oder Bearbeiten eines Stands ein Foto der Ablesung hochladen
// (am Handy auch mit der Kamera). Muster `mitAbgelegterDatei` (./beleg-buchung.ts): Recht am Ort des Zählers vor dem
// Ablegen, Datei geprüft (Typ am Inhalt, nur JPEG/PNG/WebP, Bildmaße), Dokument und Stand in einer Transaktion unter der
// Sperre auf den Datei-Hash, bei jedem Fehler wird die Datei aufgeräumt.
//
// Das Dokument liegt am Ort des Zählers (Einheit bzw. Wohnobjekt bei Allgemeinzählern), Kategorie Protokoll, Titel
// „Zählerfoto <Art> <Nummer> vom <Datum>“, Datum des Stands. Agent: nicht die Kategorie Foto – die gehört zum Exposé
// (Galerie, Titelbild, Finanzierungsübersicht, Besichtigungen, höchstens 40 Fotos je Einheit); ein Ablesefoto darf dort
// nicht erscheinen. Eigene Datei, damit der Worker (Übergabe-Abschluss importiert ./zaehlerstaende.ts) nichts von der
// Bildprüfung lädt.

import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { ZAEHLER_ART_BEZEICHNUNG } from "@/lib/zaehler";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { bildTypAmInhalt } from "@/server/bildmasse";
import { kodiereNeu } from "@/server/bild-neu";
import { db } from "@/server/db";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { pruefeDatei } from "@/server/speicher";
import { mitAbgelegterDatei } from "./beleg-buchung";
import { erzeugeDokument, pruefeNeuesDokument, type HochgeladeneDatei } from "./dokumente";
import { istDoppelt, pruefe, pruefeVersion } from "./gemeinsam";
import { zaehlerstandSchema } from "./zaehler-schemata";
import { aendereZaehlerstand, aendereZaehlerstandInTx, legeZaehlerstandAn, legeZaehlerstandAnInTx, MELDUNG_DOPPELT_STAND, MELDUNG_UEBERGABE_FEST } from "./zaehlerstaende";

export const FOTO_FELD = "foto";
const MELDUNG_KEIN_BILD = "Bitte ein Foto als JPEG, PNG oder WebP hochladen.";
const ZAEHLER_UNBEKANNT = "Diesen Zähler gibt es nicht.";
const STAND_UNBEKANNT = "Diesen Zählerstand gibt es nicht.";

function pruefeFotoDatei(datei: HochgeladeneDatei): string {
  if (datei.inhalt.length === 0) throw new EingabeFehler({ [FOTO_FELD]: "Die Datei ist leer." });
  const geprueft = pruefeDatei(datei.inhalt, datei.name);
  if (!geprueft.ok) throw new EingabeFehler({ [FOTO_FELD]: geprueft.meldung });
  const typ = bildTypAmInhalt(datei.inhalt);
  if (!typ || typ === "image/tiff") throw new EingabeFehler({ [FOTO_FELD]: MELDUNG_KEIN_BILD });
  pruefeFotoMasse(datei.inhalt, FOTO_FELD);
  return typ;
}

/** Felder und Datei zusammen prüfen: Fehler beider Teile erscheinen gemeinsam. */
function pruefeMitFoto<T>(lesen: () => T, datei: HochgeladeneDatei): { werte: T; mimeTyp: string } {
  let mimeTyp = "";
  let dateiFehler: Record<string, string> = {};
  try {
    mimeTyp = pruefeFotoDatei(datei);
  } catch (f) {
    if (!(f instanceof EingabeFehler)) throw f;
    dateiFehler = f.feldFehler;
  }
  try {
    const werte = lesen();
    if (Object.keys(dateiFehler).length) throw new EingabeFehler(dateiFehler);
    return { werte, mimeTyp };
  } catch (f) {
    if (f instanceof EingabeFehler && Object.keys(dateiFehler).length) throw new EingabeFehler({ ...f.feldFehler, ...dateiFehler }, f.message);
    throw f;
  }
}

async function zaehlerOrt(zaehlerId: string, meldung: string) {
  const z = await db.zaehler.findUnique({ where: { id: zaehlerId }, select: { id: true, art: true, nummer: true, wohnungId: true, wohnobjektId: true } });
  if (!z) throw new NichtGefundenFehler(meldung);
  return z;
}

const fotoTitel = (z: { art: string; nummer: string }, datum: Date) =>
  `Zählerfoto ${(ZAEHLER_ART_BEZEICHNUNG as Record<string, string>)[z.art] ?? z.art} ${z.nummer} vom ${formatiereDatum(datum)}`.slice(0, 200);

/** Stand erfassen; mit `datei` zugleich das Foto (Dokument am Ort des Zählers, am Stand verknüpft). */
export async function legeZaehlerstandMitFotoAn(akteur: Akteur, zaehlerId: string, eingabe: unknown, datei: HochgeladeneDatei | null) {
  verlangeSchreiben(akteur);
  if (!datei) return legeZaehlerstandAn(akteur, zaehlerId, eingabe);
  const { werte: daten, mimeTyp } = pruefeMitFoto(() => pruefe(zaehlerstandSchema, eingabe), datei);
  const z = await zaehlerOrt(zaehlerId, ZAEHLER_UNBEKANNT);
  await verlangeOrt(akteur, z, "aendern", ZAEHLER_UNBEKANNT);
  try {
    return await mitAbgelegterDatei(await kodiereNeu(datei, { feld: FOTO_FELD }), mimeTyp, async (tx, abgelegt) => {
      const neu = pruefeNeuesDokument({
        kategorie: "PROTOKOLL",
        titel: fotoTitel(z, daten.datum),
        datum: datumZuEingabe(daten.datum),
        ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }),
      });
      const dok = await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: "zaehlerstand" });
      return legeZaehlerstandAnInTx(tx, akteur, zaehlerId, daten, dok.id);
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ datum: MELDUNG_DOPPELT_STAND });
    throw fehler;
  }
}

/** Stand bearbeiten; mit `datei` wird das Foto ersetzt (das bisherige Dokument bleibt unter den Dokumenten). */
export async function aendereZaehlerstandMitFoto(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, datei: HochgeladeneDatei | null) {
  verlangeSchreiben(akteur);
  if (!datei) return aendereZaehlerstand(akteur, id, baseVersion, eingabe);
  const { werte, mimeTyp } = pruefeMitFoto(() => ({ version: pruefeVersion(baseVersion), daten: pruefe(zaehlerstandSchema, eingabe) }), datei);
  const s = await db.zaehlerstand.findUnique({ where: { id }, select: { zaehlerId: true, quelle: true } });
  if (!s) throw new NichtGefundenFehler(STAND_UNBEKANNT);
  const z = await zaehlerOrt(s.zaehlerId, STAND_UNBEKANNT);
  await verlangeOrt(akteur, z, "aendern", STAND_UNBEKANNT);
  if (s.quelle === "UEBERGABE") throw new RegelFehler(MELDUNG_UEBERGABE_FEST);
  try {
    return await mitAbgelegterDatei(await kodiereNeu(datei, { feld: FOTO_FELD }), mimeTyp, async (tx, abgelegt) => {
      const neu = pruefeNeuesDokument({
        kategorie: "PROTOKOLL",
        titel: fotoTitel(z, werte.daten.datum),
        datum: datumZuEingabe(werte.daten.datum),
        ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }),
      });
      const dok = await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: `zaehlerstand:${id}` });
      return aendereZaehlerstandInTx(tx, akteur, id, werte.version, werte.daten, dok.id);
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ datum: MELDUNG_DOPPELT_STAND });
    throw fehler;
  }
}
