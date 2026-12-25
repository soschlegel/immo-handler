// Texterkennung (Paket „ocr“): Stand und Nachlauf für Administratoren (Einstellungen › Automatik), Anstoß je
// Dokument (ab EDITOR, auch per Schreib-Key über REST). Die Erkennung selbst läuft im Worker
// (src/server/jobs/arten/texterkennung.ts); sie ist lokal, es gehen keine Daten nach außen.

import type { Prisma } from "@/generated/prisma/client";
import { OCR_OHNE_KATEGORIEN, OCR_TYPEN, texterkennungMoeglich, texterkennungStartbar } from "@/lib/texterkennung";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { JOB_TEXTERKENNUNG, legeJobAn } from "@/server/jobs/warteschlange";
import { ocrEinstellungen } from "@/server/texterkennung/einstellungen";
import { texterkennungVerfuegbar } from "@/server/texterkennung/verfuegbar";
import { verlangeDokumentImBereich } from "./dokumente";

/** Texterkennung auf dem Server nicht verfügbar (die REST-API antwortet darauf mit 409). */
export class TexterkennungNichtVerfuegbarFehler extends RegelFehler {}

const MELDUNG_TEXTEBENE =
  "Dieses Dokument hat bereits eine Textebene. Die Texterkennung ist für Scans und Fotos von Schriftstücken gedacht.";
const MELDUNG_TYP = "Für diesen Dateityp oder diese Kategorie gibt es keine Texterkennung (nur PDF, JPEG, PNG, WebP, TIFF; keine Fotos).";

/** Dokumente ohne Text (Textlänge 0); geschützte haben nie einen und zählen nicht. */
const OHNE_TEXT: Prisma.DokumentWhereInput = { geschuetzt: false, OR: [{ text: null }, { text: "" }] };

/** Ohne Text, geeigneter Typ und Kategorie. */
const GEEIGNET: Prisma.DokumentWhereInput = {
  AND: [OHNE_TEXT, { mimeTyp: { in: [...OCR_TYPEN] } }, { kategorie: { notIn: [...OCR_OHNE_KATEGORIEN] } }],
};

/** Für den Nachlauf: geeignet und noch nicht (erfolgreich) versucht, nicht geplant oder laufend. */
const NACHLAUF: Prisma.DokumentWhereInput = { AND: [GEEIGNET, { ocrStatus: { in: ["KEINE", "NICHT_VERFUEGBAR", "FEHLER"] } }] };

async function verlangeVerfuegbar(): Promise<void> {
  const v = await texterkennungVerfuegbar();
  if (!v.verfuegbar) throw new TexterkennungNichtVerfuegbarFehler(v.meldung);
}

/** Stand für Einstellungen › Automatik (nur ADMIN über die Web-Sitzung). */
export async function texterkennungStand(akteur: Akteur) {
  verlangeVerwalten(akteur);
  const zaehle = (where: Prisma.DokumentWhereInput) => db.dokument.count({ where });
  const [verfuegbarkeit, ohneText, geeignet, nachlauf, ausstehend, laeuft, erkannt, ohneErgebnis, fehler, letzteFehler] =
    await Promise.all([
      texterkennungVerfuegbar(),
      zaehle(OHNE_TEXT),
      zaehle(GEEIGNET),
      zaehle(NACHLAUF),
      zaehle({ ocrStatus: "AUSSTEHEND" }),
      zaehle({ ocrStatus: "LAEUFT" }),
      zaehle({ ocrStatus: "FERTIG", textQuelle: "TEXTERKENNUNG" }),
      zaehle({ ocrStatus: "FERTIG", NOT: { textQuelle: "TEXTERKENNUNG" } }),
      zaehle({ ocrStatus: "FEHLER" }),
      db.dokument.findMany({
        where: { ocrStatus: "FEHLER" },
        select: { id: true, titel: true, ocrFehler: true, ocrAm: true },
        orderBy: [{ ocrAm: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        take: 5,
      }),
    ]);
  const e = ocrEinstellungen();
  return {
    verfuegbarkeit,
    grenzen: { maxSeiten: e.maxSeiten, maxMb: Math.round(e.maxBytes / 1024 / 1024), zeitlimitSekunden: e.zeitlimitMs / 1000 },
    ohneText,
    geeignet,
    nachlauf,
    ausstehend,
    laeuft,
    erkannt,
    ohneErgebnis,
    fehler,
    letzteFehler,
  };
}

/**
 * Nachlauf für den Bestand (nur ADMIN über die Web-Sitzung): merkt alle geeigneten Dokumente ohne Text vor
 * (AUSSTEHEND). Jobs legt der Worker gestaffelt an (`planeTexterkennung`). Mehrfach auslösbar: Geplante und laufende
 * werden nicht erneut vorgemerkt, erfolgreich erkannte nicht wiederholt.
 */
export async function starteTexterkennungNachlauf(akteur: Akteur) {
  verlangeVerwalten(akteur);
  await verlangeVerfuegbar();
  return db.$transaction(async (tx) => {
    const { count } = await tx.dokument.updateMany({ where: NACHLAUF, data: { ocrStatus: "AUSSTEHEND", ocrFehler: null } });
    await auditEintrag(tx, akteur, "texterkennung_nachlauf", "Dokument", "nachlauf", { anzahl: count });
    return { vorgemerkt: count };
  });
}

/**
 * Texterkennung für ein Dokument (erneut) starten (ab EDITOR, auch per Schreib-Key). Nur für Dokumente ohne
 * Textebene: ohne Text, mit Text aus einer früheren Texterkennung oder wenn der Auszug schon als zu dünn galt.
 */
export async function starteTexterkennung(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  await verlangeDokumentImBereich(akteur, id, "aendern");
  await verlangeVerfuegbar();
  return db.$transaction(async (tx) => {
    const dok = await tx.dokument.findUnique({
      where: { id },
      select: { id: true, titel: true, mimeTyp: true, kategorie: true, text: true, textQuelle: true, ocrStatus: true, geschuetzt: true },
    });
    if (!dok) throw new NichtGefundenFehler("Dieses Dokument gibt es nicht.");
    if (dok.geschuetzt) throw new RegelFehler("Dieses Dokument ist geschützt: Sein Text wird nicht erkannt.");
    if (!texterkennungMoeglich(dok.mimeTyp, dok.kategorie)) throw new RegelFehler(MELDUNG_TYP);
    if (dok.textQuelle === "AUSZUG" && dok.text?.trim() && dok.ocrStatus === "KEINE") throw new RegelFehler(MELDUNG_TEXTEBENE);
    const job = await legeJobAn(tx, JOB_TEXTERKENNUNG, { objekt: id });
    if (texterkennungStartbar(dok.ocrStatus)) {
      await tx.dokument.update({ where: { id }, data: { ocrStatus: "AUSSTEHEND", ocrFehler: null } });
    }
    await auditEintrag(tx, akteur, "texterkennung", "Dokument", id, { titel: dok.titel, jobId: job.id });
    return { jobId: job.id, neu: job.neu };
  });
}
