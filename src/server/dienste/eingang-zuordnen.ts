// Einträge des Eingangs werden Dokumente (Paket „nacharbeit8“: aus eingang.ts gelöst). Die Datei des Eintrags wird unverändert
// abgelegt. In der Web-Oberfläche kann ein Zuschnitt mitkommen, den der Browser aus dem Bild gerechnet hat (`src/lib/scan/`): Er
// wird geprüft wie eine hochgeladene Datei und tritt an die Stelle des Bilds. Das Original verschwindet erst nach dem
// erfolgreichen Ablegen; scheitert etwas, liegt der Eintrag unverändert im Eingang.

import { FOTO_TYPEN } from "@/lib/fotos-dokument";
import { EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { bereinigeDateiname, legeDateiAb, pruefeDatei, sha256 } from "@/server/speicher";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei, type AbgelegteDatei, type HochgeladeneDatei } from "./dokumente";
import { sperreEigenenEintrag, verlangeEingang } from "./eingang";

export const ZUSCHNITT_FELD = "zuschnitt";
export const MELDUNG_ZUSCHNITT = "Ein Zuschnitt gehört zu einem Foto (JPEG, PNG oder WebP). Bitte „Original behalten“ wählen oder neu zuschneiden.";

const istFotoTyp = (typ: string) => (FOTO_TYPEN as readonly string[]).includes(typ);

/** Prüft einen Zuschnitt wie eine hochgeladene Datei (Inhalt, Endung, 25 MB); er muss ein Foto sein und zu einem Foto gehören. */
export function pruefeZuschnitt(akteur: Akteur, eintrag: { mimeTyp: string }, zuschnitt: HochgeladeneDatei): AbgelegteDatei {
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Ein Zuschnitt geht nur in der Web-Oberfläche.");
  const g = pruefeDatei(zuschnitt.inhalt, zuschnitt.name);
  const meldung = !g.ok ? g.meldung : istFotoTyp(eintrag.mimeTyp) && istFotoTyp(g.mimeTyp) ? null : MELDUNG_ZUSCHNITT;
  if (!g.ok || meldung) throw new EingabeFehler({ [ZUSCHNITT_FELD]: meldung! }, meldung!);
  return { hash: sha256(zuschnitt.inhalt), dateiname: bereinigeDateiname(zuschnitt.name), mimeTyp: g.mimeTyp, groesse: zuschnitt.inhalt.length };
}

/** `arbeit` macht aus der Datei eines eigenen Eintrags ein Dokument; danach verschwindet der Eintrag, alles in einer Transaktion. */
export async function mitEingangsDatei<T>(
  akteur: Akteur,
  id: string,
  zuschnitt: HochgeladeneDatei | null,
  arbeit: (tx: Tx, eintrag: { id: string; dateiname: string; titel: string | null }, datei: AbgelegteDatei) => Promise<T>,
): Promise<T> {
  const nutzerId = verlangeEingang(akteur);
  const aufraeumen = new Set<string>();
  try {
    return await db.$transaction(async (tx) => {
      const e = await sperreEigenenEintrag(tx, nutzerId, id);
      let datei: AbgelegteDatei = { hash: e.sha256, dateiname: e.dateiname, mimeTyp: e.mimeTyp, groesse: e.groesse };
      if (zuschnitt) {
        datei = pruefeZuschnitt(akteur, e, zuschnitt);
        aufraeumen.add(e.sha256).add(datei.hash);
        await sperreDatei(tx, datei.hash);
        await legeDateiAb(zuschnitt.inhalt);
      }
      const ergebnis = await arbeit(tx, e, datei);
      await tx.eingangsDatei.delete({ where: { id: e.id } });
      return ergebnis;
    });
  } finally {
    // Räumt nur weg, worauf nichts mehr verweist: nach einem Fehler den Zuschnitt, nach Erfolg das Original.
    for (const hash of aufraeumen) await raeumeDateiAuf(hash);
  }
}

/**
 * Ordnet einen Eintrag zu: legt über den Dokument-Dienst ein Dokument am gewählten Ort an (Prüfung von Ort, Rolle und Freigabe wie
 * beim Upload, Job „Text auslesen“) und entfernt den Eintrag. `zuschnitt` nur aus der Web-Oberfläche.
 */
export async function ordneEingangZu(akteur: Akteur, id: string, eingabe: unknown, zuschnitt: HochgeladeneDatei | null = null) {
  verlangeEingang(akteur);
  const neu = pruefeNeuesDokument(eingabe);
  return mitEingangsDatei(akteur, id, zuschnitt, async (tx, e, datei) => {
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
