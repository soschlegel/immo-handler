// Schreiben zu einem Schaden (Paket „schaeden“): Auftrag an den Handwerker und Terminankündigung an den Mieter als PDF.
// Texte und Regeln: src/lib/schaeden/schreiben.ts. Nur ein Mensch in der Web-Oberfläche ab EDITOR; nichts wird verschickt,
// kein Status ändert sich. Der Auftrag liegt am Ort des Schadens, die Terminankündigung am Mietverhältnis; beide sind mit dem
// Schaden verknüpft und nicht für Mieter freigegeben.
//
// Nutzt sharp (Fotos im Auftrag): nicht aus Dateien importieren, die der Worker lädt.

import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { ANGEBOT_TITEL, AUFTRAG_TITEL, AUFTRAG_VORLAGE, baueAuftrag, baueTerminankuendigung, KOSTEN_ARTEN, TERMIN_TITEL, TERMIN_VORLAGE } from "@/lib/schaeden/schreiben";
import { MAX_BESCHREIBUNG, MAX_TITEL } from "@/lib/schaeden/arten";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { betreiberAngaben, eigentumDesObjekts, vermieterAus, vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { plaetze } from "@/server/last/plaetze";
import { bildFuerPdf, MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { briefAlsPdf, briefSatz, setzeBrief } from "@/server/pdf/brief";
import { leseAbgelegteDatei } from "@/server/speicher";
import { mitAbgelegterDatei } from "./beleg-buchung";
import { erzeugeDokument, pruefeNeuesDokument } from "./dokumente";
import { finanzOrtFelder, finanzOrtVon } from "./finanz-ort";
import { pruefe } from "./gemeinsam";
import { holeSchaden, UNBEKANNT_SCHADEN } from "./schaeden";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";
import { datumOpt, euroOpt, jaNeinOpt, optText, pflichtText } from "./schemata";

export const MELDUNG_NUR_WEB = "Schreiben zu einem Schaden erzeugt nur ein Mensch in der Web-Oberfläche – kein API-Key oder Assistent.";
export const MELDUNG_OHNE_HANDWERKER = "Bitte zuerst am Schaden unter „Handwerker und Termin“ einen Handwerker wählen.";
export const MELDUNG_OHNE_TERMIN = "Bitte zuerst am Schaden unter „Handwerker und Termin“ einen Termin eintragen.";
export const MELDUNG_OHNE_MIETER = "Eine Terminankündigung gibt es nur, wenn der Schaden zu einem Mietverhältnis gehört.";

async function lade(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
  const x = await holeSchaden(akteur, id);
  await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(x)), "aendern", UNBEKANNT_SCHADEN);
  return x;
}

/** Vermieter, Name und Anschrift des Orts (Einheit mit eigener Anschrift, sonst Objekt). */
async function ortDaten(x: { wohnobjektId: string | null; wohnungId: string | null }) {
  if (x.wohnungId) {
    const w = await db.wohnung.findUniqueOrThrow({
      where: { id: x.wohnungId },
      select: { bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { name: true, strasse: true, plz: true, ort: true } } },
    });
    return { ortName: `${w.wohnobjekt.name} · ${w.bezeichnung}`, anschrift: mietsacheAnschrift(w, w.wohnobjekt), vermieter: (await vermieterDerEinheit(db, x.wohnungId)).vermieter };
  }
  const id = x.wohnobjektId!;
  const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id }, select: { name: true, strasse: true, plz: true, ort: true } });
  const { anteile } = await eigentumDesObjekts(db, id);
  return { ortName: o.name, anschrift: { strasse: o.strasse, plz: o.plz, ort: o.ort }, vermieter: vermieterAus(anteile, anteile.length > 0 ? null : await betreiberAngaben(db)).vermieter };
}

/** Vorbelegung der Dialoge: Rechnungsanschrift (Vermieter). */
export async function schadenSchreibenVorgaben(akteur: Akteur, id: string) {
  const v = (await ortDaten(await lade(akteur, id))).vermieter;
  return { rechnungAn: v.length ? [v.map((y) => y.name).join(", "), v[0].anschrift].filter(Boolean).join("\n") : "" };
}

const auftragSchema = z
  .object({
    datum: datumOpt(),
    beschreibung: pflichtText("Bitte beschreiben, was zu tun ist.", MAX_BESCHREIBUNG),
    wunschtermin: optText(200),
    kostenArt: z.enum(KOSTEN_ARTEN, { error: "Bitte wählen, was zu den Kosten im Schreiben steht." }).default("OHNE"),
    kostenrahmen: euroOpt(),
    mieterNennen: jaNeinOpt(),
    rechnungAn: optText(500),
    zusatz: optText(1000),
    /** Ids der Fotos am Schaden, die als Anlage mitgehen */
    fotoIds: z.array(z.string().max(50)).max(20, "Höchstens 20 Fotos als Anlage.").default([]),
  })
  .superRefine((d, ctx) => {
    if (d.kostenArt === "RAHMEN" && !d.kostenrahmen) ctx.addIssue({ code: "custom", path: ["kostenrahmen"], message: "Bitte den Kostenrahmen angeben." });
  });

const FOTOS = { spalten: 2, maxHoehe: 300 } as const;

/** Lädt die gewählten Fotos des Schadens, neu kodiert für das PDF (ohne Metadaten). */
async function ladeAnlagen(schadenId: string, ids: readonly string[]) {
  if (ids.length === 0) return [];
  const liste = await db.schadenFoto.findMany({ where: { schadenId, id: { in: [...new Set(ids)] } }, select: { sha256: true, mimeTyp: true }, orderBy: { reihenfolge: "asc" } });
  if (liste.length !== new Set(ids).size) throw new EingabeFehler({ fotoIds: "Mindestens eines der Fotos gibt es nicht mehr. Bitte die Seite neu laden." });
  return plaetze.fotos.mit(async () => {
    const fertig = [];
    for (const [i, f] of liste.entries()) {
      const bild = await bildFuerPdf(await leseAbgelegteDatei(f.sha256), f.mimeTyp, { kante: 1400, immerNeu: true });
      fertig.push({ daten: bild.daten ?? undefined, beschriftung: `Foto ${i + 1}`, platzhalter: MELDUNG_BILD_ZU_GROSS });
    }
    return fertig;
  });
}

/** Erzeugt „Auftrag zur Reparatur“ bzw. „Bitte um ein Angebot“ an den Handwerker und legt das PDF am Schaden ab. */
export async function erzeugeHandwerkerauftrag(akteur: Akteur, id: string, eingabe: unknown) {
  const x = await lade(akteur, id);
  const d = pruefe(auftragSchema, eingabe);
  if (!x.kontakt) throw new RegelFehler(MELDUNG_OHNE_HANDWERKER);
  const datum = d.datum ?? heute();
  const k = await db.kontakt.findUniqueOrThrow({ where: { id: x.kontakt.id }, select: { name: true, firma: true, anschrift: true } });
  const o = await ortDaten(x);
  // Name und Telefon des Mieters nur mit ausdrücklichem Haken; ohne ihn werden sie gar nicht erst geladen.
  const vorOrt =
    d.mieterNennen && x.mietverhaeltnisId
      ? await db.mieter.findMany({ where: { mietverhaeltnisId: x.mietverhaeltnisId }, select: { name: true, telefon: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] })
      : null;
  const fotos = await ladeAnlagen(id, d.fotoIds);
  const brief = baueAuftrag({
    ...o,
    vermieter: o.vermieter.map((v) => ({ name: v.name, personenart: v.personenart, anschrift: v.anschrift, vertretenDurch: v.vertretenDurch, email: v.email, telefon: v.telefon })),
    handwerker: k,
    datum,
    titel: x.titel,
    beschreibung: d.beschreibung,
    raum: x.raum,
    wunschtermin: d.wunschtermin,
    kosten: d.kostenArt === "RAHMEN" ? { art: "RAHMEN", betragCent: d.kostenrahmen! } : { art: d.kostenArt },
    vorOrt,
    rechnungAn: d.rechnungAn,
    zusatz: d.zusatz,
    fotos: fotos.length,
  });
  const titel = d.kostenArt === "ANGEBOT" ? ANGEBOT_TITEL : AUFTRAG_TITEL;
  const satz = briefSatz(brief, { thema: titel });
  setzeBrief(satz, brief);
  if (fotos.length > 0) {
    satz.neueSeite();
    satz.ueberschrift("Anlage: Fotos");
    satz.bilderReihe(fotos, FOTOS);
  }
  const pdf = await satz.alsBuffer();
  const tag = formatiereDatum(datum);
  const ort = finanzOrtVon(x);
  const neu = pruefeNeuesDokument({ titel: `${titel} vom ${tag} – ${kontaktAnzeigeName(k)}`.slice(0, 200), kategorie: "KORRESPONDENZ", datum: datumZuEingabe(datum), ort: `${ort.art}:${ort.id}` });
  const name = `${d.kostenArt === "ANGEBOT" ? "Angebotsanfrage" : "Handwerkerauftrag"}_${dateinameTeil(o.ortName)}_${tag.replace(/\./g, "-")}.pdf`;
  return mitAbgelegterDatei({ name, inhalt: pdf }, "application/pdf", async (tx, abgelegt) => {
    const dok = await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: "Schaden" });
    await tx.dokument.update({ where: { id: dok.id }, data: { schadenId: id, schadenRolle: "SCHREIBEN" } });
    await tx.schaden.update({ where: { id }, data: { bewegtAm: new Date() } });
    await auditEintrag(tx, akteur, "exportieren", "Schaden", id, { dokumentId: dok.id, schreiben: "auftrag", vorlage: AUFTRAG_VORLAGE.version, mieterGenannt: vorOrt !== null, fotos: fotos.length });
    return { dokumentId: dok.id };
  });
}

const terminSchema = z.object({ datum: datumOpt(), anlass: pflichtText("Bitte den Schaden in Worten nennen.", MAX_TITEL), zusatz: optText(1000) });

/** Erzeugt „Ankündigung eines Termins“ an die Mieter und legt das PDF am Mietverhältnis und am Schaden ab. */
export async function erzeugeTerminankuendigung(akteur: Akteur, id: string, eingabe: unknown) {
  const x = await lade(akteur, id);
  const d = pruefe(terminSchema, eingabe);
  if (!x.mietverhaeltnisId) throw new RegelFehler(MELDUNG_OHNE_MIETER);
  if (!x.kontakt) throw new RegelFehler(MELDUNG_OHNE_HANDWERKER);
  if (!x.terminAm) throw new RegelFehler(MELDUNG_OHNE_TERMIN);
  const datum = d.datum ?? heute();
  if (x.terminAm.getTime() < datum.getTime()) throw new RegelFehler("Der Termin liegt vor dem Datum des Schreibens. Bitte zuerst den Termin am Schaden ändern.", "datum");
  const b = await briefDaten(x.mietverhaeltnisId, datum);
  const firma = x.kontakt.firma?.trim() || kontaktAnzeigeName(x.kontakt);
  const brief = baueTerminankuendigung({
    vermieter: b.vermieter,
    mieter: b.mieter,
    mietsache: b.mietsache,
    empfaenger: b.empfaenger,
    datum,
    anlass: d.anlass,
    raum: x.raum,
    firma,
    termin: { terminAm: x.terminAm, terminVon: x.terminVon, terminBis: x.terminBis },
    zusatz: d.zusatz,
  });
  const pdf = await briefAlsPdf(brief, { thema: TERMIN_TITEL });
  return mitSchreibenAmMv(
    akteur,
    x.mietverhaeltnisId,
    pdf,
    {
      titel: `Terminankündigung zum ${formatiereDatum(x.terminAm)} – ${b.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `Terminankuendigung_${dateinameTeil(b.mietsache.bezeichnung)}_${formatiereDatum(x.terminAm).replace(/\./g, "-")}.pdf`,
      datum,
      objektArt: "Schaden",
      vorlage: TERMIN_VORLAGE.version,
    },
    async (tx, dokumentId) => {
      await tx.dokument.update({ where: { id: dokumentId }, data: { schadenId: id, schadenRolle: "SCHREIBEN" } });
      await tx.schaden.update({ where: { id }, data: { bewegtAm: new Date() } });
      return { objektId: id, wert: {} };
    },
  );
}
