// Wohnungsgeberbestätigung und freiwillige Bestätigung des Auszugs (Paket „interessenten“). Rechtsstand und Fristen:
// src/lib/wohnungsgeber/regeln.ts. Erzeugen und Festhalten nur ab EDITOR in der Web-Oberfläche; die App übermittelt nichts an ein Portal.
//
// Wohnungsgeber sind alle Vermieter laut `vermieterDerEinheit`, die Anschrift kommt aus `mietsacheAnschrift`. Weitere einziehende Personen
// (z. B. Kinder) gehen nur in die Bescheinigung, nie in die Stammdaten.

import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { wgbFelder, WGB_TITEL, WGB_VORLAGE } from "@/lib/wohnungsgeber/angaben";
import { AUSZUG_TITEL, AUSZUG_VORLAGE, baueAuszugsbestaetigung } from "@/lib/wohnungsgeber/auszug";
import { namenAusZeilen, WGB_SCHRITT, wgbFrist, wgbStand } from "@/lib/wohnungsgeber/regeln";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { vermieterVollstaendig } from "@/server/interessenten/vermieter";
import { briefAlsPdf } from "@/server/pdf/brief";
import { wohnungsgeberbestaetigungPdf } from "@/server/pdf/wohnungsgeberbestaetigung";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { erledigeAppAufgabenInTx } from "./aufgaben-erledigen";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { datumOpt, datumPflicht, jaNeinOpt, optText } from "./schemata";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";

const UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_NUR_WEB = "Bescheinigungen erzeugt nur ein Mensch in der Web-Oberfläche – kein API-Key oder Assistent.";
export const MELDUNG_WOHNUNGSGEBER_FEHLT = "Name und Anschrift des Vermieters fehlen. Bitte dem Objekt Eigentümer zuordnen oder unter Einstellungen die Angaben des Betreibers eintragen.";
export const MELDUNG_STELLPLATZ = "Eine Wohnungsgeberbestätigung gibt es nur für Wohnungen und Häuser.";
const MAX_WEITERE = 12;

async function lade(akteur: Akteur, id: string) {
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, "lesen", UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id },
    select: {
      id: true,
      version: true,
      wohnungId: true,
      beginn: true,
      ende: true,
      wgbAusgestelltAm: true,
      wgbWeg: true,
      wgbZuordnungsmerkmal: true,
      mieter: { select: { name: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] },
      wohnung: { select: { art: true, bezeichnung: true, lage: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true, meldebehoerdeUrl: true } } } },
    },
  });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  return mv;
}

async function ausgangswerte(mv: Awaited<ReturnType<typeof lade>>) {
  const v = await vermieterDerEinheit(db, mv.wohnungId);
  return {
    /** `betreiber`: Es ist kein Eigentümer zugeordnet; dann bitte prüfen, ob er abweicht */
    quelle: v.quelle,
    vollstaendig: vermieterVollstaendig(v),
    wohnungsgeber: v.vermieter.map((x) => ({ name: x.name, anschrift: x.anschrift })),
    wohnung: { ...mietsacheAnschrift(mv.wohnung, mv.wohnung.wohnobjekt), lage: mv.wohnung.lage },
    personen: mv.mieter.map((m) => m.name),
  };
}

/** Die zuletzt erzeugte Bestätigung, soweit das Dokument noch am Mietverhältnis liegt. */
async function letztesDokument(mietverhaeltnisId: string): Promise<string | null> {
  const [d] = await db.$queryRaw<{ id: string }[]>`
    SELECT d.id FROM "AuditLog" a JOIN "Dokument" d ON d.id = a.details->>'dokumentId'
    WHERE a."objektArt" = 'Wohnungsgeberbestaetigung' AND a."objektId" = ${mietverhaeltnisId} AND a.aktion IN ('exportieren', 'erzeugen')
      AND d."mietverhaeltnisId" = ${mietverhaeltnisId}
    ORDER BY a.zeitpunkt DESC, a.id DESC LIMIT 1`;
  return d?.id ?? null;
}

/** Stand, Frist und Angaben für den Onlinedienst (ab VIEWER). */
export async function holeWohnungsgeber(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  const mv = await lade(akteur, mietverhaeltnisId);
  const [a, dokumentId] = await Promise.all([ausgangswerte(mv), letztesDokument(mv.id)]);
  return {
    ...a,
    dokumentId,
    stand: wgbStand({ ...mv, art: mv.wohnung.art }, heute()),
    frist: wgbFrist(mv.beginn),
    einzug: mv.beginn,
    ausgestelltAm: mv.wgbAusgestelltAm,
    weg: mv.wgbWeg,
    zuordnungsmerkmal: mv.wgbZuordnungsmerkmal,
    onlinedienst: mv.wohnung.wohnobjekt.meldebehoerdeUrl,
    version: mv.version,
    /** Auszugstag, wenn er erreicht ist (dann gibt es die Bestätigung des Auszugs) */
    ausgezogenAm: mv.ende && mv.ende.getTime() <= heute().getTime() ? mv.ende : null,
    felder: wgbFelder({ wohnungsgeber: a.wohnungsgeber, eigentuemer: null, einzug: mv.beginn, wohnung: a.wohnung, personen: a.personen }),
  };
}
export type WohnungsgeberAnsicht = Awaited<ReturnType<typeof holeWohnungsgeber>>;

async function ladeZumErzeugen(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
  const mv = await lade(akteur, id);
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, "aendern", UNBEKANNT);
  return mv;
}

const erzeugenSchema = z.object({
  einzug: datumPflicht("Bitte das Einzugsdatum angeben."),
  weiterePersonen: optText(1500),
  eigentuemer: optText(300),
  beauftragt: optText(200),
  datum: datumOpt(),
  festhalten: jaNeinOpt(),
});

/** Erzeugt die Bescheinigung und legt sie am Mietverhältnis ab; `festhalten` trägt sie als auf Papier ausgestellt ein. */
export async function erzeugeWohnungsgeberbestaetigung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  const mv = await ladeZumErzeugen(akteur, mietverhaeltnisId);
  const d = pruefe(erzeugenSchema, eingabe);
  if (mv.wohnung.art === "STELLPLATZ") throw new RegelFehler(MELDUNG_STELLPLATZ);
  const a = await ausgangswerte(mv);
  if (!a.vollstaendig) throw new RegelFehler(MELDUNG_WOHNUNGSGEBER_FEHLT);
  const weitere = namenAusZeilen(d.weiterePersonen);
  if (weitere.length > MAX_WEITERE) throw new EingabeFehler({ weiterePersonen: `Höchstens ${MAX_WEITERE} weitere Personen.` });
  const datum = d.datum ?? heute();
  const pdf = await wohnungsgeberbestaetigungPdf({ wohnungsgeber: a.wohnungsgeber, eigentuemer: d.eigentuemer, einzug: d.einzug, wohnung: a.wohnung, personen: [...a.personen, ...weitere], beauftragt: d.beauftragt, datum });
  return mitSchreibenAmMv(
    akteur,
    mv.id,
    pdf,
    {
      titel: `${WGB_TITEL} zum ${formatiereDatum(d.einzug)} – ${a.personen.join(", ")}`,
      dateiname: `Wohnungsgeberbestaetigung_${dateinameTeil(mv.wohnung.bezeichnung)}_${datumZuEingabe(d.einzug)}.pdf`,
      datum,
      // eigene Art im AuditLog: Mehrfach erzeugt sind es Fassungen, aber nie Fassungen der Auszugsbestätigung
      objektArt: "Wohnungsgeberbestaetigung",
      vorlage: `${WGB_TITEL} ${WGB_VORLAGE.version}`,
    },
    async (tx) => {
      if (d.festhalten) {
        await tx.mietverhaeltnis.update({ where: { id: mv.id }, data: { wgbAusgestelltAm: datum, wgbWeg: "PAPIER", wgbZuordnungsmerkmal: null, version: { increment: 1 } } });
        await erledigeAppAufgabenInTx(tx, akteur, mv.id, [{ einzugSchritt: WGB_SCHRITT }]);
      }
      return { objektId: mv.id, wert: {} };
    },
  );
}

const standSchema = z
  .object({ ausgestelltAm: datumOpt(), weg: z.preprocess((w) => (w === "" || w === undefined ? null : w), z.enum(["PAPIER", "ELEKTRONISCH"], { error: "Bitte Papier oder elektronisch wählen." }).nullable()), zuordnungsmerkmal: optText(100) })
  .superRefine((d, ctx) => {
    if (d.ausgestelltAm && !d.weg) ctx.addIssue({ code: "custom", path: ["weg"], message: "Bitte wählen, wie bestätigt wurde." });
    if (!d.ausgestelltAm && (d.weg || d.zuordnungsmerkmal)) ctx.addIssue({ code: "custom", path: ["ausgestelltAm"], message: "Bitte den Tag angeben oder alle Felder leeren." });
    if (d.ausgestelltAm && d.ausgestelltAm.getTime() > heute().getTime()) ctx.addIssue({ code: "custom", path: ["ausgestelltAm"], message: "Der Tag darf nicht in der Zukunft liegen." });
  });

/** Hält fest, wann und wie bestätigt wurde; leer = wieder offen. */
export async function setzeWohnungsgeberStand(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  await ladeZumErzeugen(akteur, mietverhaeltnisId);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(standSchema, eingabe);
  await db.$transaction(async (tx) => {
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id: mietverhaeltnisId, version },
      data: { wgbAusgestelltAm: d.ausgestelltAm, wgbWeg: d.weg, wgbZuordnungsmerkmal: d.weg === "ELEKTRONISCH" ? d.zuordnungsmerkmal : null, version: { increment: 1 } },
    });
    if (count === 0) throw new KonfliktFehler();
    await auditEintrag(tx, akteur, "aendern", "Mietverhaeltnis", mietverhaeltnisId, { wohnungsgeberbestaetigung: d.ausgestelltAm ? formatiereDatum(d.ausgestelltAm) : "offen", weg: d.weg });
    if (d.ausgestelltAm) await erledigeAppAufgabenInTx(tx, akteur, mietverhaeltnisId, [{ einzugSchritt: WGB_SCHRITT }]);
  });
}

const auszugSchema = z.object({ datum: datumOpt(), auszug: datumPflicht("Bitte den Auszugstag angeben."), zusatz: optText(1000) });

/** Erzeugt „Bestätigung des Auszugs“ (freiwillig) und legt sie am Mietverhältnis ab. */
export async function erzeugeAuszugsbestaetigung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  const mv = await ladeZumErzeugen(akteur, mietverhaeltnisId);
  const d = pruefe(auszugSchema, eingabe);
  if (!mv.ende) throw new RegelFehler("Bestätigen lässt sich der Auszug erst, wenn am Mietverhältnis ein Ende eingetragen ist.");
  const datum = d.datum ?? heute();
  if (d.auszug.getTime() > datum.getTime()) throw new EingabeFehler({ auszug: "Der Auszugstag liegt nach dem Datum des Schreibens. Bestätigt wird nur, was geschehen ist." });
  const b = await briefDaten(mv.id, datum);
  if (b.vermieter.length === 0) throw new RegelFehler(MELDUNG_WOHNUNGSGEBER_FEHLT);
  const unterschrift = await einsetzer?.lade("AUSZUGSBESTAETIGUNG", b.absenderIds);
  const pdf = await briefAlsPdf(baueAuszugsbestaetigung({ ...b, datum, auszug: d.auszug, zusatz: d.zusatz }), { thema: AUSZUG_TITEL, unterschrift: unterschrift?.bild });
  return mitSchreibenAmMv(
    akteur,
    mv.id,
    pdf,
    {
      titel: `${AUSZUG_TITEL} zum ${formatiereDatum(d.auszug)} – ${b.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `Auszugsbestaetigung_${dateinameTeil(mv.wohnung.bezeichnung)}_${datumZuEingabe(d.auszug)}.pdf`,
      datum,
      objektArt: "Auszugsbestaetigung",
      vorlage: `${AUSZUG_TITEL} ${AUSZUG_VORLAGE.version}`,
      unterschrift,
    },
    async (tx) => {
      await erledigeAppAufgabenInTx(tx, akteur, mv.id, [{ auszugSchritt: "AUSZUGSBESTAETIGUNG" }]);
      return { objektId: mv.id, wert: {} };
    },
  );
}
