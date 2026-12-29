// PDF eines abgeschlossenen Übergabeprotokolls als Dokument am Mietverhältnis (Kategorie PROTOKOLL, für den Mieter
// freigegeben, weil er mit unterschrieben hat). Entsteht beim Abschließen (uebergabeprotokolle.ts) in derselben
// Transaktion wie Status und AuditLog; für ältere Protokolle ohne PDF (oder nach Löschen des Dokuments) über
// `erzeugeUebergabePdf` (ab EDITOR, Web-Sitzung). Das PDF wird vor der Transaktion gesetzt: Scheitert es, ändert sich nichts.

import { datumZuEingabe } from "@/lib/datum";
import { UEBERGABE_ART_BEZEICHNUNG } from "@/lib/uebergabe";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { vermieterBezeichnung } from "@/lib/eigentum";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { db, type Tx } from "@/server/db";
import { flaecheErlaubt, masseAmInhalt, UNTERSCHRIFT_MAX_KANTE, UNTERSCHRIFT_MAX_PIXEL } from "@/server/bildmasse";
import { bildFuerPdf } from "@/server/pdf/bilder";
import { bereinigeDateiname, dateiVorhanden, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { uebergabeprotokollAlsPdf, type ProtokollBilder } from "@/server/uebergabe/pdf";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { protokollAnsicht } from "@/server/uebergabe/ansicht";
import { sperreProtokoll, verlangeAufnahme, verlangeProtokollOrt } from "./uebergabe-gemeinsam";
import { ladeProtokoll, type ProtokollRoh } from "@/server/uebergabe/laden";

const MELDUNG_PDF = "Das PDF des Protokolls ließ sich nicht erzeugen";

/** Ein gesetztes PDF mit den Angaben für das Dokument. */
export interface ProtokollPdf {
  pdf: Buffer;
  hash: string;
  neu: ReturnType<typeof pruefeNeuesDokument>;
  dateiname: string;
}

/** Liest Fotos und Unterschriften aus der Ablage. Fehlt eine Datei, scheitert die Erzeugung mit verständlicher Meldung. */
async function ladeBilder(p: ProtokollRoh): Promise<ProtokollBilder> {
  const fotos = await db.protokollFoto.findMany({ where: { protokollId: p.id }, select: { id: true, sha256: true, mimeTyp: true, dateiname: true } });
  const lies = async (sha: string, was: string) => {
    if (!(await dateiVorhanden(sha))) throw new RegelFehler(`${MELDUNG_PDF}: ${was} fehlt in der Ablage. Das Protokoll bleibt unverändert.`);
    return leseAbgelegteDatei(sha);
  };
  const bilder: ProtokollBilder = { fotos: new Map(), unterschriften: {} };
  for (const f of fotos) {
    // Verkleinert (und WebP als JPEG), sonst unverändert; das PDF bleibt so handlich (ab 0.2.30).
    const pdfBild = await bildFuerPdf(await lies(f.sha256, `Das Foto „${f.dateiname}“`), f.mimeTyp);
    bilder.fotos.set(f.id, { inhalt: pdfBild.daten, mimeTyp: f.mimeTyp, zuGross: pdfBild.zuGross });
  }
  // Unterschriften werden unverändert eingebettet (pdfkit dekodiert PNG): vorher die Maße prüfen (Paket „sicher“;
  // beim Setzen schon begrenzt, hier auch für ältere Protokolle). Zu groß → sichtbarer Vermerk statt Bild; ohne
  // lesbare Maße wie bisher: pdfkit kann das Bild nicht öffnen, die Erzeugung scheitert mit Meldung.
  const unterschrift = async (sha: string, rolle: "vermieter" | "mieter", was: string) => {
    const inhalt = await lies(sha, was);
    const masse = masseAmInhalt(inhalt);
    if (masse && !flaecheErlaubt(masse, UNTERSCHRIFT_MAX_PIXEL, UNTERSCHRIFT_MAX_KANTE)) (bilder.unterschriftenZuGross ??= {})[rolle] = true;
    else bilder.unterschriften[rolle] = inhalt;
  };
  if (p.unterschriftVermieterSha) await unterschrift(p.unterschriftVermieterSha, "vermieter", "Die Unterschrift des Vermieters");
  if (p.unterschriftMieterSha) await unterschrift(p.unterschriftMieterSha, "mieter", "Die Unterschrift des Mieters");
  return bilder;
}

/**
 * Setzt das PDF für ein Protokoll im Stand „abgeschlossen am `abgeschlossenAm`“ (beim Abschließen aus dem Entwurf, dessen
 * Zählerangaben die Angaben der Zähler der Wohnung bekommen – wie sie der Abschluss festhält).
 */
export async function setzeProtokollPdf(p: ProtokollRoh, abgeschlossenAm: Date): Promise<ProtokollPdf> {
  const bilder = await ladeBilder(p);
  const ansicht = { ...protokollAnsicht(p), status: "ABGESCHLOSSEN" as const, abgeschlossenAm };
  ansicht.keineZaehler = ansicht.zaehler.length === 0;
  const vermieter = (await vermieterDerEinheit(db, p.mietverhaeltnis.wohnungId)).vermieter.map((v) => v.name);
  if (vermieter.length > 0) ansicht.vermieter = vermieterBezeichnung(vermieter);
  let pdf: Buffer;
  try {
    pdf = await uebergabeprotokollAlsPdf(ansicht, bilder);
  } catch (fehler) {
    const grund = fehler instanceof Error ? fehler.message : String(fehler);
    throw new RegelFehler(`${MELDUNG_PDF} (${grund}). Das Protokoll bleibt unverändert.`);
  }
  const art = UEBERGABE_ART_BEZEICHNUNG[p.art];
  const titel = `Übergabeprotokoll ${art} ${ansicht.datum}`;
  const dateiname = bereinigeDateiname(
    `Übergabeprotokoll ${art} ${p.mietverhaeltnis.wohnung.bezeichnung} ${datumZuEingabe(p.datum)}.pdf`.replace(/[\\/:*?<>|"]/g, "-"),
  );
  const neu = pruefeNeuesDokument({
    titel,
    kategorie: "PROTOKOLL",
    datum: datumZuEingabe(p.datum),
    fuerMieter: true,
    mietverhaeltnisId: p.mietverhaeltnisId,
  });
  return { pdf, hash: sha256(pdf), neu, dateiname };
}

/** Legt die Datei ab und das Dokument an (in der Transaktion des Aufrufers). Liefert die Id des Dokuments. */
export async function legeProtokollPdfAb(tx: Tx, akteur: Akteur, protokollId: string, p: ProtokollPdf): Promise<string> {
  await sperreDatei(tx, p.hash);
  await legeDateiAb(p.pdf);
  const dok = await erzeugeDokument(
    tx,
    akteur,
    p.neu,
    { hash: p.hash, dateiname: p.dateiname, mimeTyp: "application/pdf", groesse: p.pdf.length },
    { herkunft: `Uebergabeprotokoll:${protokollId}` },
  );
  return dok.id;
}

/**
 * Erzeugt das PDF für ein abgeschlossenes Protokoll ohne PDF (vor diesem Paket abgeschlossen oder Dokument gelöscht):
 * ab EDITOR über die Web-Sitzung. Datei, Dokument, Verknüpfung und AuditLog in einer Transaktion.
 */
export async function erzeugeUebergabePdf(akteur: Akteur, id: string) {
  verlangeAufnahme(akteur);
  await verlangeProtokollOrt(akteur, id, "aendern");
  const p = await ladeProtokoll({ id });
  if (p.status !== "ABGESCHLOSSEN" || !p.abgeschlossenAm) throw new RegelFehler("Ein PDF gibt es erst für ein abgeschlossenes Protokoll.");
  if (p.dokumentId) throw new RegelFehler("Für dieses Protokoll gibt es schon ein PDF.");
  const gesetzt = await setzeProtokollPdf(p, p.abgeschlossenAm);
  try {
    return await db.$transaction(async (tx) => {
      await sperreProtokoll(tx, id);
      const jetzt = await tx.uebergabeprotokoll.findUnique({ where: { id }, select: { dokumentId: true } });
      if (!jetzt) throw new NichtGefundenFehler("Dieses Übergabeprotokoll gibt es nicht.");
      if (jetzt.dokumentId) throw new RegelFehler("Für dieses Protokoll gibt es schon ein PDF.");
      const dokumentId = await legeProtokollPdfAb(tx, akteur, id, gesetzt);
      await tx.uebergabeprotokoll.update({ where: { id }, data: { dokumentId } });
      await auditEintrag(tx, akteur, "pdf-erzeugen", "Uebergabeprotokoll", id, { dokumentId, groesse: gesetzt.pdf.length });
      return { dokumentId, mietverhaeltnisId: p.mietverhaeltnisId };
    });
  } catch (fehler) {
    await raeumeDateiAuf(gesetzt.hash);
    throw fehler;
  }
}
