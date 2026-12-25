// Paket „beleg“: Buchung und Beleg in einem Schritt.
// - `legeBuchungMitBelegAn` / `aendereBuchungMitBeleg`: Datei im Buchungsdialog hochladen (bzw. am Handy fotografieren).
// - `bucheEingangAlsBeleg`: ein Eintrag des Eingangs wird Beleg einer neuen Buchung; der Eintrag ist danach erledigt.
//
// Regeln:
// - Die Datei wird geprüft wie jeder Upload (Typ am Inhalt, Endung, 25 MB) und bei Bildern zusätzlich an den Maßen
//   (`pruefeFotoMasse`); die Meldung steht am Feld `belegDatei`, zusammen mit etwaigen Fehlern der Buchungsfelder.
// - Rechte wie Buchung ändern plus Dokument anlegen am Ort (Sicht, eingeschränkte Personen). Der Ort wird geprüft,
//   bevor die Datei abgelegt wird (fremder Ort → 404 ohne Datei).
// - Dokument und Buchung entstehen in einer Transaktion unter der Sperre auf den Datei-Hash. Scheitert die Buchung,
//   gibt es kein Dokument; die Datei räumt `raeumeDateiAuf` weg, wenn sonst niemand auf sie verweist.
// - Liegt dieselbe Datei (gleicher Hash; bei neu kodierten Fotos auch der Hash der gesendeten Datei) schon als Dokument an einem Ort, der als Beleg der Buchung gilt
//   (`belegBedingung`), wird das vorhandene Dokument verknüpft statt ein zweites angelegt (`vorhanden: true`).
// - Neues Dokument: Kategorie RECHNUNG (in der Jahresmappe „Rechnungen“), Titel aus der Beschreibung (sonst
//   „<Kategorie> vom <Datum>“), Belegdatum = Datum der Buchung; Job „Text auslesen“ wie bei jedem Upload.

import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { verlangeOhneMetadaten } from "@/server/bild-metadaten";
import { bildTypAmInhalt } from "@/server/bildmasse";
import { db, type Tx } from "@/server/db";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { bereinigeDateiname, legeDateiAb, pruefeDatei, sha256 } from "@/server/speicher";
import { aendereBuchung, aendereBuchungInTx, legeBuchungAn, legeBuchungAnInTx, MELDUNG_BUCHUNG_UNBEKANNT } from "./buchungen";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei, type AbgelegteDatei, type HochgeladeneDatei } from "./dokumente";
import { verlangeEingang } from "./eingang";
import { mitEingangsDatei } from "./eingang-zuordnen";
import { buchungSchema, type BuchungDaten } from "./finanz-schemata";
import { belegBedingung, finanzOrtVon, leseFinanzOrt, verlangeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeVersion } from "./gemeinsam";

/** Feld der Datei im Buchungsdialog (Fehlermeldungen stehen dort). */
export const BELEG_DATEI_FELD = "belegDatei";
export const MELDUNG_BELEG_VORHANDEN = "Diese Datei lag hier schon als Dokument – das vorhandene Dokument ist jetzt als Beleg verknüpft.";

export interface BuchungMitBelegErgebnis {
  buchung: Awaited<ReturnType<typeof legeBuchungAn>>;
  /** das vorhandene Dokument mit derselben Datei wurde verknüpft (kein neues angelegt) */
  vorhanden: boolean;
}

/** Datei eines Belegs prüfen: Meldung oder erkannter Typ. */
function pruefeBelegDatei(datei: HochgeladeneDatei): { meldung: string } | { mimeTyp: string } {
  if (datei.inhalt.length === 0) return { meldung: "Die Datei ist leer." };
  const geprueft = pruefeDatei(datei.inhalt, datei.name);
  if (!geprueft.ok) return { meldung: geprueft.meldung };
  if (bildTypAmInhalt(datei.inhalt)) {
    try {
      pruefeFotoMasse(datei.inhalt, BELEG_DATEI_FELD);
    } catch (fehler) {
      if (fehler instanceof EingabeFehler) return { meldung: fehler.feldFehler[BELEG_DATEI_FELD] };
      throw fehler;
    }
  }
  return { mimeTyp: geprueft.mimeTyp };
}

/** Buchungsfelder und Datei zusammen prüfen: Fehler beider Teile erscheinen gemeinsam. */
function pruefeMitDatei<T>(lesen: () => T, datei: HochgeladeneDatei): { werte: T; mimeTyp: string } {
  const d = pruefeBelegDatei(datei);
  let werte: T;
  try {
    werte = lesen();
  } catch (fehler) {
    if (fehler instanceof EingabeFehler && "meldung" in d) {
      throw new EingabeFehler({ ...fehler.feldFehler, [BELEG_DATEI_FELD]: d.meldung }, fehler.message);
    }
    throw fehler;
  }
  if ("meldung" in d) throw new EingabeFehler({ [BELEG_DATEI_FELD]: d.meldung });
  return { werte, mimeTyp: d.mimeTyp };
}

function belegTitel(daten: BuchungDaten, ersatz?: string | null): string {
  const titel = daten.beschreibung?.trim() || ersatz?.trim() || `${KATEGORIE_BEZEICHNUNG[daten.kategorie]} vom ${formatiereDatum(daten.datum)}`;
  return titel.slice(0, 200);
}

/**
 * Dokument für den Beleg in der Transaktion des Aufrufers (der die Sperre auf den Hash hält): vorhandenes Dokument mit
 * derselben Datei an einem Beleg-Ort der Buchung, sonst ein neues (Kategorie RECHNUNG, Datum der Buchung).
 */
async function belegDokumentInTx(
  tx: Tx,
  akteur: Akteur,
  ort: FinanzOrt,
  daten: BuchungDaten,
  datei: AbgelegteDatei,
  herkunft: Record<string, string>,
  titelErsatz?: string | null,
): Promise<{ id: string; vorhanden: boolean }> {
  const vorhanden = await tx.dokument.findFirst({
    where: { sha256: { in: [datei.hash, ...(datei.urHash ? [datei.urHash] : [])] }, ...belegBedingung(ort) },
    select: { id: true },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  if (vorhanden) return { id: vorhanden.id, vorhanden: true };
  const neu = pruefeNeuesDokument({
    kategorie: "RECHNUNG",
    titel: belegTitel(daten, titelErsatz),
    datum: datumZuEingabe(daten.datum),
    [ort.art === "wohnung" ? "wohnungId" : "wohnobjektId"]: ort.id,
  });
  const dok = await erzeugeDokument(tx, akteur, neu, datei, herkunft);
  return { id: dok.id, vorhanden: false };
}

/** Datei (Bilder immer ohne Metadaten der Kamera) ablegen und `arbeit` in einer Transaktion unter der Sperre auf den Hash; bei Fehlern Datei aufräumen. */
export async function mitAbgelegterDatei<T>(datei: HochgeladeneDatei, mimeTyp: string, arbeit: (tx: Tx, abgelegt: AbgelegteDatei) => Promise<T>) {
  const inhalt = verlangeOhneMetadaten(datei.inhalt, mimeTyp);
  const hash = sha256(inhalt);
  const abgelegt: AbgelegteDatei = { hash, dateiname: bereinigeDateiname(datei.name), mimeTyp, groesse: inhalt.length, urHash: datei.urHash };
  let bleibt = false;
  try {
    const ergebnis = await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(inhalt);
      return arbeit(tx, abgelegt);
    });
    bleibt = !datei.urHash;
    return ergebnis;
  } finally {
    // Auch nach Erfolg: Wurde ein vorhandenes Dokument mit der ursprünglichen Datei verknüpft, braucht niemand die neue.
    if (!bleibt) await raeumeDateiAuf(hash);
  }
}

/** Weitere Arbeit in derselben Transaktion nach dem Anlegen (Paket „schaeden“: Buchung mit einem Schaden verknüpfen). */
export type NachBuchung = (tx: Tx, buchung: { id: string }) => Promise<void>;

/**
 * Legt eine Buchung an; mit `datei` zugleich den Beleg (Dokument am Ort der Buchung, verknüpft). Ohne Datei wie
 * `legeBuchungAn` (dann gilt `dokumentId` aus der Eingabe). Mit Datei wird `dokumentId` der Eingabe ersetzt.
 */
export async function legeBuchungMitBelegAn(akteur: Akteur, eingabe: unknown, datei: HochgeladeneDatei | null, danach?: NachBuchung): Promise<BuchungMitBelegErgebnis> {
  verlangeSchreiben(akteur);
  if (!datei) return { buchung: await legeBuchungAn(akteur, eingabe, danach), vorhanden: false };
  const { werte, mimeTyp } = pruefeMitDatei(() => ({ ort: leseFinanzOrt(eingabe), daten: pruefe(buchungSchema, eingabe) }), datei);
  const { ort, daten } = werte;
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => {
    const beleg = await belegDokumentInTx(tx, akteur, ort, daten, abgelegt, { herkunft: "buchung" });
    const buchung = await legeBuchungAnInTx(tx, akteur, ort, { ...daten, dokumentId: beleg.id });
    await danach?.(tx, buchung);
    return { buchung, vorhanden: beleg.vorhanden };
  });
}

/** Ändert eine Buchung (alle Felder wie `aendereBuchung`); mit `datei` wird sie als neuer Beleg abgelegt und verknüpft. */
export async function aendereBuchungMitBeleg(
  akteur: Akteur,
  id: string,
  baseVersion: unknown,
  eingabe: unknown,
  datei: HochgeladeneDatei | null,
): Promise<BuchungMitBelegErgebnis> {
  verlangeSchreiben(akteur);
  if (!datei) return { buchung: await aendereBuchung(akteur, id, baseVersion, eingabe), vorhanden: false };
  const { werte, mimeTyp } = pruefeMitDatei(() => ({ version: pruefeVersion(baseVersion), daten: pruefe(buchungSchema, eingabe) }), datei);
  const { version, daten } = werte;
  // Ort und Recht vor dem Ablegen der Datei (fremde Buchung → 404 ohne Datei); in der Transaktion noch einmal.
  const alt = await db.buchung.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true } });
  if (!alt) throw new NichtGefundenFehler(MELDUNG_BUCHUNG_UNBEKANNT);
  await verlangeOrt(akteur, alt, "aendern", MELDUNG_BUCHUNG_UNBEKANNT);
  const ort = finanzOrtVon(alt);
  return mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => {
    const beleg = await belegDokumentInTx(tx, akteur, ort, daten, abgelegt, { herkunft: `buchung:${id}` });
    const buchung = await aendereBuchungInTx(tx, akteur, id, version, { ...daten, dokumentId: beleg.id });
    return { buchung, vorhanden: beleg.vorhanden };
  });
}

/**
 * „Als Beleg buchen“ im Eingang: Ort und Buchungsfelder wie beim Anlegen einer Buchung; der eigene Eintrag wird
 * Dokument (bzw. das vorhandene mit derselben Datei verknüpft), die Buchung entsteht mit diesem Beleg, der Eintrag
 * verschwindet – alles in einer Transaktion. Rechte: Eingang (ab EDITOR) plus Buchung anlegen am Ort.
 */
export async function bucheEingangAlsBeleg(akteur: Akteur, id: string, eingabe: unknown, zuschnitt: HochgeladeneDatei | null = null): Promise<BuchungMitBelegErgebnis> {
  verlangeEingang(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(buchungSchema, eingabe);
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return mitEingangsDatei(akteur, id, { zuschnitt }, async (tx, e, datei) => {
    const beleg = await belegDokumentInTx(tx, akteur, ort, daten, datei, { herkunft: `eingang:${e.id}` }, e.titel);
    const buchung = await legeBuchungAnInTx(tx, akteur, ort, { ...daten, dokumentId: beleg.id });
    await auditEintrag(tx, akteur, "eingang-zuordnen", "EingangsDatei", e.id, {
      dateiname: e.dateiname,
      dokumentId: beleg.id,
      buchungId: buchung.id,
      ort: `${ort.art}:${ort.id}`,
      ...(zuschnitt ? { zugeschnitten: true } : {}),
    });
    return { buchung, vorhanden: beleg.vorhanden };
  });
}
