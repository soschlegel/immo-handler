// Aus den gewählten Dateien eines Upload-Felds die eine Datei des Dokuments machen (Paket „fotos“): eine Datei bleibt eine
// Datei (ein Foto neu kodiert, `src/server/bild-neu.ts`, Paket „nacharbeit8“); mehrere Fotos werden zu einem PDF (src/server/pdf/fotos-pdf.ts). Danach geht es im vorhandenen
// Ablage-Weg weiter (`legeDokumentAn`, `mitAbgelegterDatei`, Eingang) – Ort, Rechte, Größe, Doppelte und
// Texterkennung gelten also unverändert. Dazu: Fotos, die schon als einzelne Einträge im Eingang liegen, zusammenfügen.
//
// Das Zusammenfügen läuft in der Anfrage (wenige Sekunden, höchstens zwei gleichzeitig je Prozess), nicht im Worker:
// Das Worker-Bündel bleibt ohne sharp. Diese Datei deshalb nie aus Diensten importieren, die der Worker lädt.

import { formatiereDatum, heute } from "@/lib/datum";
import { kuerze, MAX_TITEL } from "@/lib/eingang";
import { MAX_FOTOS, MAX_FOTOS_EINGANG, pdfDateiname } from "@/lib/fotos-dokument";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { kodiereNeu } from "@/server/bild-neu";
import { db } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import { fotosZuPdf, type DateiQuelle } from "@/server/pdf/fotos-pdf";
import { bereinigeDateiname, dateiVorhanden, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { raeumeDateiAuf, sperreDatei, type HochgeladeneDatei } from "./dokumente";
import { verlangeEingang } from "./eingang";
import { zuschnittZu } from "./eingang-zuordnen";

export const MELDUNG_KATEGORIE_FOTO =
  "In der Kategorie „Foto“ bleibt jedes Foto ein eigenes Dokument. Bitte die Fotos einzeln hochladen oder eine andere Kategorie wählen.";
export const MELDUNG_ZWEI_FOTOS = "Bitte mindestens zwei Fotos auswählen.";
const MELDUNG_EINTRAG_WEG = "Mindestens eines der Fotos liegt nicht (mehr) im Eingang. Bitte die Seite neu laden.";

/**
 * Die eine Datei zu den gewählten Dateien: keine → null, eine → sie selbst (Fotos neu kodiert), mehrere Fotos → ein PDF. Mit
 * `fuerEingang` bleibt ein einzelnes Bild, wie es ist (neu kodiert wird beim Zuordnen). Fehler stehen am Feld `feld`. `titel` gibt dem PDF den Dateinamen; `kategorie` FOTO lässt sich nicht zusammenfügen.
 */
export async function alsEineDatei(
  akteur: Akteur,
  quellen: readonly DateiQuelle[],
  o: { feld?: string; titel?: string | null; kategorie?: unknown; fuerEingang?: boolean } = {},
): Promise<HochgeladeneDatei | null> {
  verlangeSchreiben(akteur);
  const feld = o.feld ?? "datei";
  // Ein leeres Datei-Feld schickt eine Datei ohne Namen und Inhalt.
  const echte = quellen.filter((q) => q.name || q.groesse > 0);
  if (echte.length === 0) return null;
  if (echte.length === 1) {
    if (echte[0].groesse === 0) return null;
    const datei = { name: echte[0].name, inhalt: await echte[0].lese() };
    return o.fuerEingang ? datei : kodiereNeu(datei, { feld, pixelBehalten: o.kategorie === "GRUNDRISS" });
  }
  if (o.kategorie === "FOTO") throw new EingabeFehler({ [feld]: MELDUNG_KATEGORIE_FOTO });
  const inhalt = await plaetze.fotos.mit(() => fotosZuPdf(echte, { feld }));
  return { name: pdfDateiname(o.titel, formatiereDatum(heute())), inhalt };
}

/** Zuschnitte aus dem Browser je Eintrag (Id → Bild), Paket „nacharbeit8“ */
export type Zuschnitte = ReadonlyMap<string, HochgeladeneDatei>;

/**
 * Fügt eigene Einträge des Eingangs (Fotos) in der Reihenfolge von `ids` zu einem PDF-Eintrag zusammen; die einzelnen
 * Einträge verschwinden in derselben Transaktion. Ein Zuschnitt tritt an die Stelle des Bilds seines Eintrags. Nur in der Web-Oberfläche; fremde oder unbekannte Ids → 404.
 */
export async function fuegeEingangZusammen(akteur: Akteur, ids: readonly string[], eingabe: { titel?: unknown } = {}, zuschnitte: Zuschnitte = new Map()): Promise<{ id: string; seiten: number }> {
  const nutzerId = verlangeEingang(akteur, true);
  const auswahl = [...new Set(ids)];
  if (auswahl.length < 2) throw new EingabeFehler({ ids: MELDUNG_ZWEI_FOTOS }, MELDUNG_ZWEI_FOTOS);
  if (auswahl.length > MAX_FOTOS) throw new EingabeFehler({ ids: `Höchstens ${MAX_FOTOS} Fotos je Dokument.` });
  const gefunden = new Map((await db.eingangsDatei.findMany({ where: { nutzerId, id: { in: auswahl } } })).map((e) => [e.id, e]));
  const eintraege = auswahl.map((id) => {
    const e = gefunden.get(id);
    if (!e) throw new NichtGefundenFehler(MELDUNG_EINTRAG_WEG);
    return e;
  });
  const quellen = eintraege.map((e): DateiQuelle => {
    const zuschnitt = zuschnitte.get(e.id);
    if (zuschnitt) {
      const datei = zuschnittZu(akteur, e, zuschnitt);
      return { name: datei.name, groesse: datei.inhalt.length, lese: async () => datei.inhalt };
    }
    return {
      name: e.dateiname,
      groesse: e.groesse,
      lese: async () => {
        if (!(await dateiVorhanden(e.sha256))) throw new EingabeFehler({ ids: `Die Datei „${e.dateiname}“ fehlt in der Ablage.` });
        return new Uint8Array(await leseAbgelegteDatei(e.sha256));
      },
    };
  });
  const inhalt = await plaetze.fotos.mit(() => fotosZuPdf(quellen, { feld: "ids", maxEingabe: MAX_FOTOS_EINGANG }));

  const titel = kuerze(eingabe.titel, MAX_TITEL) ?? eintraege.find((e) => e.titel)?.titel ?? null;
  const text = eintraege.find((e) => e.text)?.text ?? null;
  const dateiname = bereinigeDateiname(pdfDateiname(titel, formatiereDatum(heute())));
  const hash = sha256(inhalt);
  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      // Wie beim Ablegen: Änderungen am Eingang einer Person nacheinander, danach die Zeilen, zuletzt der neue Hash.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`eingang:${nutzerId}`}))`;
      const { count } = await tx.eingangsDatei.deleteMany({ where: { nutzerId, id: { in: auswahl } } });
      if (count !== auswahl.length) throw new NichtGefundenFehler(MELDUNG_EINTRAG_WEG);
      await sperreDatei(tx, hash);
      await legeDateiAb(inhalt);
      const neu = await tx.eingangsDatei.create({
        data: { nutzerId, dateiname, mimeTyp: "application/pdf", groesse: inhalt.length, sha256: hash, titel, text },
        select: { id: true },
      });
      await auditEintrag(tx, akteur, "eingang-zusammenfuegen", "EingangsDatei", neu.id, { dateiname, seiten: auswahl.length, aus: auswahl, ...(zuschnitte.size > 0 ? { zugeschnitten: auswahl.filter((x) => zuschnitte.has(x)).length } : {}) });
      return neu.id;
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
  for (const alt of new Set(eintraege.map((e) => e.sha256))) await raeumeDateiAuf(alt);
  return { id, seiten: auswahl.length };
}
