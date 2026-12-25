// Einträge des Eingangs werden Dokumente (Paket „nacharbeit8“: aus eingang.ts gelöst). Bilder gehen dabei durch denselben Weg wie
// ein hochgeladenes Foto (`src/server/bild-neu.ts`). In der Web-Oberfläche kann ein Zuschnitt mitkommen, den der Browser aus dem Bild
// des Eintrags gerechnet hat (`src/lib/scan/`): Er ersetzt beim Ablegen das Bild. Das Original verschwindet erst nach dem
// erfolgreichen Ablegen; scheitert etwas, liegt der Eintrag unverändert im Eingang.
//
// Nutzt sharp: nicht aus Dateien importieren, die der Worker lädt (AGENTS.md).

import { FOTO_TYPEN } from "@/lib/fotos-dokument";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { kodiereNeu } from "@/server/bild-neu";
import { db, type Tx } from "@/server/db";
import { dateiVorhanden, erkenneTyp, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei, verlangeZielOrt, type AbgelegteDatei, type HochgeladeneDatei } from "./dokumente";
import { sperreEigenenEintrag, UNBEKANNT_EINGANG, verlangeEingang } from "./eingang";

export const ZUSCHNITT_FELD = "zuschnitt";
export const MELDUNG_ZUSCHNITT = "Das zugeschnittene Bild ist nicht lesbar. Bitte „Original behalten“ wählen oder neu zuschneiden.";

const istFotoTyp = (typ: string | null) => typ !== null && (FOTO_TYPEN as readonly string[]).includes(typ);

/** Prüft einen Zuschnitt zu einem Eintrag und gibt ihm dessen Namen (Endung nach dem Inhalt). */
export function zuschnittZu(akteur: Akteur, eintrag: { dateiname: string; mimeTyp: string }, zuschnitt: HochgeladeneDatei): HochgeladeneDatei {
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Ein Zuschnitt geht nur in der Web-Oberfläche.");
  const typ = erkenneTyp(zuschnitt.inhalt);
  if (!istFotoTyp(eintrag.mimeTyp) || !istFotoTyp(typ)) throw new EingabeFehler({ [ZUSCHNITT_FELD]: MELDUNG_ZUSCHNITT }, MELDUNG_ZUSCHNITT);
  const endung = typ === "image/jpeg" ? "jpg" : typ!.slice("image/".length);
  return { name: `${eintrag.dateiname.replace(/\.[A-Za-z0-9]{1,5}$/, "")}.${endung}`, inhalt: zuschnitt.inhalt };
}

/**
 * `arbeit` macht aus der Datei eines eigenen Eintrags ein Dokument; danach verschwindet der Eintrag, alles in einer Transaktion.
 * Bilder sind neu kodiert, bevor die Transaktion beginnt (`grundriss`: nur ohne Metadaten).
 */
export async function mitEingangsDatei<T>(
  akteur: Akteur,
  id: string,
  o: { zuschnitt?: HochgeladeneDatei | null; grundriss?: boolean },
  arbeit: (tx: Tx, eintrag: { id: string; dateiname: string; titel: string | null }, datei: AbgelegteDatei) => Promise<T>,
): Promise<T> {
  const nutzerId = verlangeEingang(akteur);
  const vorab = await db.eingangsDatei.findFirst({ where: { id, nutzerId }, select: { sha256: true, dateiname: true, mimeTyp: true } });
  if (!vorab) throw new NichtGefundenFehler(UNBEKANNT_EINGANG);
  let neu: { hash: string; datei: HochgeladeneDatei } | null = null;
  // Fehlt die Datei, meldet es `sperreEigenenEintrag`.
  if (o.zuschnitt || (istFotoTyp(vorab.mimeTyp) && (await dateiVorhanden(vorab.sha256)))) {
    const quelle = o.zuschnitt ? zuschnittZu(akteur, vorab, o.zuschnitt) : { name: vorab.dateiname, inhalt: new Uint8Array(await leseAbgelegteDatei(vorab.sha256)) };
    const datei = await kodiereNeu(quelle, { feld: ZUSCHNITT_FELD, pixelBehalten: o.grundriss });
    const hash = sha256(datei.inhalt);
    if (hash !== vorab.sha256) neu = { hash, datei };
  }
  try {
    return await db.$transaction(async (tx) => {
      const e = await sperreEigenenEintrag(tx, nutzerId, id);
      let datei: AbgelegteDatei = { hash: e.sha256, dateiname: e.dateiname, mimeTyp: e.mimeTyp, groesse: e.groesse };
      if (neu) {
        await sperreDatei(tx, neu.hash);
        await legeDateiAb(neu.datei.inhalt);
        // Die Datei des Eintrags zählt weiter für „schon vorhanden“, ein Zuschnitt ist etwas Eigenes.
        datei = { hash: neu.hash, dateiname: neu.datei.name, mimeTyp: erkenneTyp(neu.datei.inhalt) ?? e.mimeTyp, groesse: neu.datei.inhalt.length, ...(o.zuschnitt ? {} : { urHash: e.sha256 }) };
      }
      const ergebnis = await arbeit(tx, e, datei);
      await tx.eingangsDatei.delete({ where: { id: e.id } });
      return ergebnis;
    });
  } finally {
    // Räumt nur weg, worauf nichts mehr verweist: nach einem Fehler die neue Datei, nach Erfolg das Original.
    for (const hash of new Set([vorab.sha256, ...(neu ? [neu.hash] : [])])) await raeumeDateiAuf(hash);
  }
}

/**
 * Ordnet einen Eintrag zu: legt über den Dokument-Dienst ein Dokument am gewählten Ort an (Prüfung von Ort, Rolle und Freigabe wie
 * beim Upload, Job „Text auslesen“) und entfernt den Eintrag. `zuschnitt` nur aus der Web-Oberfläche.
 */
export async function ordneEingangZu(akteur: Akteur, id: string, eingabe: unknown, zuschnitt: HochgeladeneDatei | null = null) {
  verlangeEingang(akteur);
  const neu = pruefeNeuesDokument(eingabe);
  await verlangeZielOrt(akteur, neu.ort);
  return mitEingangsDatei(akteur, id, { zuschnitt, grundriss: neu.daten.kategorie === "GRUNDRISS" }, async (tx, e, datei) => {
    const dok = await erzeugeDokument(tx, akteur, neu, datei, { herkunft: `eingang:${e.id}` });
    await auditEintrag(tx, akteur, "eingang-zuordnen", "EingangsDatei", e.id, {
      dateiname: e.dateiname,
      dokumentId: dok.id,
      ort: `${neu.ort.art}:${neu.ort.id}`,
      ...(zuschnitt ? { zugeschnitten: true } : {}),
    });
    return dok;
  });
}
