// Aufhebungsverträge am Mietverhältnis (Paket „kuendigung“), gebaut wie der Mietvertrag: Entwurf mit Vorbelegung, erzeugen
// (PDF als Dokument der Kategorie Korrespondenz, nicht für Mieter freigegeben), danach unveränderlich. Text:
// src/lib/aufhebung/. Unterschriften laufen über `haengeVertragsdokumentAn` mit `aufhebungsvertragId`; der Zustand
// („teilweise“, „unterschrieben“) wird mit `vertragsZustand` gerechnet.
//
// Rechte: Liste ab VIEWER; alles andere ab EDITOR und nur über die Web-Sitzung (keine Keys, keine REST/MCP).
// Das Mietende setzt erst `uebernimmAufhebungsende`, und nur aus einem von allen unterschriebenen Vertrag – über denselben
// Weg wie Beenden und Kündigung (`setzeMietendeInTx`).

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { aufhebungSchema, aufhebungVorbelegen, aufhebungWerte, leseAufhebung, pruefeAufhebung, type Aufhebungsangaben } from "@/lib/aufhebung/angaben";
import { AUFHEBUNG_HINWEISBLATT, AUFHEBUNG_VORLAGE, setzeAufhebungsvertrag } from "@/lib/aufhebung/vorlage";
import { formatiereDatum, heute } from "@/lib/datum";
import { vertragsZustand } from "@/lib/mietvertrag/unterschrift";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { mietvertragAlsPdf } from "@/server/mietvertrag/pdf";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { setzeMietendeInTx } from "./mietverhaeltnisse";
import { dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";
import { jaNeinOpt } from "./schemata";
import type { AkteVertrag } from "./vertragsakte";
import { VERTRAGSDOKUMENT_AUSWAHL } from "./vertragsdokumente";

const UNBEKANNT = "Diesen Aufhebungsvertrag gibt es nicht.";
const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
const ERZEUGT = "Dieser Aufhebungsvertrag ist schon erzeugt und lässt sich nicht mehr ändern. Bitte als neuen Entwurf kopieren.";
export const MELDUNG_NICHT_UNTERSCHRIEBEN = "Das Mietende lässt sich erst übernehmen, wenn der Aufhebungsvertrag als von allen unterschrieben eingetragen ist.";

function verlangeBearbeiten(akteur: Akteur): void {
  if (!darfSchreiben(akteur)) throw new VerbotenFehler("Aufhebungsverträge erstellen ist erst ab der Rolle Bearbeiter erlaubt.");
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Aufhebungsverträge lassen sich nur über die Web-Oberfläche erstellen.");
}

/** Mietverhältnis des Vertrags nach Prüfung von Rolle, Weg und Ort. */
async function verlangeVertrag(akteur: Akteur, id: string): Promise<string> {
  verlangeBearbeiten(akteur);
  const a = await db.aufhebungsvertrag.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, a, "aendern", UNBEKANNT);
  return a.mietverhaeltnisId;
}

const LISTE = {
  id: true,
  status: true,
  vorlageVersion: true,
  angaben: true,
  erzeugtAm: true,
  geaendertAm: true,
  gesetztesEnde: true,
  dokument: { select: { id: true, titel: true } },
  exemplar: { select: { dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true } },
} as const satisfies Prisma.AufhebungsvertragSelect;

/** Entwürfe und erzeugte Aufhebungsverträge eines Mietverhältnisses, neueste zuerst (mit Ende und Zustand, ohne Angaben). */
export async function listeAufhebungsvertraege(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const liste = await db.aufhebungsvertrag.findMany({ where: { mietverhaeltnisId }, select: LISTE, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] });
  return liste.map(({ angaben, exemplar, ...a }) => ({ ...a, ende: aufhebungWerte(leseAufhebung(angaben)).werte.ende, ...vertragsZustand(a.status, exemplar) }));
}

/** Ein Aufhebungsvertrag für seine Seite: Angaben, Exemplar und das heutige Mietende. */
export async function holeAufhebungsvertrag(akteur: Akteur, id: string) {
  await verlangeVertrag(akteur, id);
  const a = await db.aufhebungsvertrag.findUniqueOrThrow({
    where: { id },
    include: {
      dokument: { select: { id: true, titel: true } },
      exemplar: { select: VERTRAGSDOKUMENT_AUSWAHL },
      mietverhaeltnis: {
        select: {
          id: true,
          beginn: true,
          ende: true,
          mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
          wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  const angaben = leseAufhebung(a.angaben);
  const namen = { vermieter: angaben.vermieter.map((v) => v.name.trim()).filter(Boolean), mieter: angaben.mieter.map((m) => m.name.trim()).filter(Boolean) };
  const akte: AkteVertrag = { id: a.id, erzeugtAm: a.erzeugtAm, dokumentId: a.dokumentId, mitBild: false, erinnerungAus: false, namen, exemplar: a.exemplar, weitere: [], ...vertragsZustand(a.status, a.exemplar) };
  return { ...a, angaben, akte, ende: aufhebungWerte(angaben).werte.ende };
}

/** Legt einen Entwurf an, vorbelegt mit Vermietern (`vermieterDerEinheit`), Mietern, Mietsache und Daten des Mietvertrags. */
export async function legeAufhebungsvertragAn(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeBearbeiten(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const mv = await tx.mietverhaeltnis.findUnique({
      where: { id: mietverhaeltnisId },
      select: {
        beginn: true,
        ende: true,
        mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
        wohnung: { select: { id: true, art: true, bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } } },
      },
    });
    if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
    // Datum des Mietvertrags: das zuletzt von beiden Seiten unterschriebene Exemplar
    const vertrag = await tx.vertragsunterschrift.findFirst({
      where: { mietverhaeltnisId, art: "VERTRAG", dokumentId: { not: null }, vermieterUnterschrieben: true, mieterUnterschrieben: true },
      select: { unterschriebenAm: true },
      orderBy: [{ unterschriebenAm: "desc" }, { id: "asc" }],
    });
    const v = await vermieterDerEinheit(tx, mv.wohnung.id);
    const angaben = aufhebungVorbelegen({
      vermieter: v.vermieter,
      mieter: mv.mieter,
      mietsache: { art: mv.wohnung.art, bezeichnung: mv.wohnung.bezeichnung, ...mietsacheAnschrift(mv.wohnung, mv.wohnung.wohnobjekt) },
      mietvertragVom: vertrag?.unterschriebenAm ?? null,
      mietbeginn: mv.beginn,
      ende: mv.ende,
    });
    const a = await tx.aufhebungsvertrag.create({ data: { mietverhaeltnisId, angaben: angaben as Prisma.InputJsonValue, vorlageVersion: AUFHEBUNG_VORLAGE.version }, select: { id: true, version: true } });
    await auditEintrag(tx, akteur, "anlegen", "Aufhebungsvertrag", a.id, { mietverhaeltnisId });
    return a;
  });
}

async function entwurfZumAendern(tx: Tx, id: string) {
  const a = await tx.aufhebungsvertrag.findUnique({ where: { id }, select: { status: true } });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  if (a.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
}

/** Speichert die Angaben (auch unvollständig); unlesbare Beträge und Daten werden abgelehnt. */
export async function aendereAufhebungsvertrag(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  await verlangeVertrag(akteur, id);
  const version = pruefeVersion(baseVersion);
  const angaben: Aufhebungsangaben = pruefe(aufhebungSchema, eingabe);
  const { fehler } = aufhebungWerte(angaben);
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  return db.$transaction(async (tx) => {
    await entwurfZumAendern(tx, id);
    const { count } = await tx.aufhebungsvertrag.updateMany({
      where: { id, version, status: "ENTWURF" },
      data: { angaben: angaben as Prisma.InputJsonValue, vorlageVersion: AUFHEBUNG_VORLAGE.version, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.aufhebungsvertrag.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Aufhebungsvertrag", id);
    return { id, version: version + 1 };
  });
}

/** Verwirft einen noch nicht erzeugten Entwurf. */
export async function verwerfeAufhebungsvertrag(akteur: Akteur, id: string) {
  const mietverhaeltnisId = await verlangeVertrag(akteur, id);
  return db.$transaction(async (tx) => {
    await entwurfZumAendern(tx, id);
    await tx.aufhebungsvertrag.delete({ where: { id } });
    await auditEintrag(tx, akteur, "verwerfen", "Aufhebungsvertrag", id, { mietverhaeltnisId });
    return { mietverhaeltnisId };
  });
}

/** Kopiert Angaben in einen neuen Entwurf; die Anschrift der Mietsache kommt neu aus der Einheit (wie beim Mietvertrag). */
export async function kopiereAufhebungsvertrag(akteur: Akteur, id: string) {
  const mietverhaeltnisId = await verlangeVertrag(akteur, id);
  return db.$transaction(async (tx) => {
    const alt = await tx.aufhebungsvertrag.findUniqueOrThrow({
      where: { id },
      select: { angaben: true, mietverhaeltnis: { select: { wohnung: { select: { anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } } } } } },
    });
    const { wohnung } = alt.mietverhaeltnis;
    const angaben = { ...leseAufhebung(alt.angaben), ...mietsacheAnschrift(wohnung, wohnung.wohnobjekt) };
    const a = await tx.aufhebungsvertrag.create({ data: { mietverhaeltnisId, angaben: angaben as Prisma.InputJsonValue, vorlageVersion: AUFHEBUNG_VORLAGE.version }, select: { id: true } });
    await auditEintrag(tx, akteur, "kopieren", "Aufhebungsvertrag", a.id, { von: id, mietverhaeltnisId });
    return a;
  });
}

/** Prüft die gespeicherten Angaben vollständig, erzeugt das PDF und sperrt den Entwurf (eine Transaktion). */
export async function erzeugeAufhebungsvertrag(akteur: Akteur, id: string, baseVersion: unknown) {
  const mietverhaeltnisId = await verlangeVertrag(akteur, id);
  const version = pruefeVersion(baseVersion);
  const a = await db.aufhebungsvertrag.findUniqueOrThrow({ where: { id }, select: { status: true, version: true, angaben: true } });
  if (a.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
  if (a.version !== version) throw new KonfliktFehler();
  const angaben = leseAufhebung(a.angaben);
  const fehler = pruefeAufhebung(angaben);
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, "Der Aufhebungsvertrag lässt sich noch nicht erzeugen. Bitte die offenen Angaben ergänzen und speichern.");
  const vertrag = setzeAufhebungsvertrag(angaben);
  const mietsache = [angaben.bezeichnung.trim(), [angaben.strasse.trim(), angaben.ort.trim()].join(", ")].join(" – ");
  const pdf = await mietvertragAlsPdf(vertrag, { mietsache, muster: { thema: "Aufhebungsvertrag", name: "Aufhebungsvertrag", hinweisblatt: AUFHEBUNG_HINWEISBLATT } });
  const datum = aufhebungWerte(angaben).werte.abschlussDatum ?? heute();
  return mitSchreibenAmMv(
    akteur,
    mietverhaeltnisId,
    pdf,
    {
      titel: `Aufhebungsvertrag ${angaben.mieter.map((m) => m.name.trim()).join(", ")} – ${angaben.bezeichnung.trim()}`,
      dateiname: `Aufhebungsvertrag_${dateinameTeil(angaben.bezeichnung)}_${formatiereDatum(datum).replace(/\./g, "-")}.pdf`,
      datum,
      objektArt: "Aufhebungsvertrag",
      vorlage: AUFHEBUNG_VORLAGE.version,
    },
    async (tx, dokumentId) => {
      const { count } = await tx.aufhebungsvertrag.updateMany({
        where: { id, version, status: "ENTWURF" },
        data: { status: "ERZEUGT", erzeugtAm: new Date(), vorlageVersion: AUFHEBUNG_VORLAGE.version, dokumentId, version: { increment: 1 } },
      });
      if (count === 0) throw new KonfliktFehler();
      return { objektId: id, wert: { mietverhaeltnisId } };
    },
  );
}

const endeSchema = z.object({ mietzeitBestaetigt: jaNeinOpt() });

/** Übernimmt das Ende aus dem von allen unterschriebenen Vertrag ins Mietverhältnis. */
export async function uebernimmAufhebungsende(akteur: Akteur, id: string, eingabe: unknown) {
  const mietverhaeltnisId = await verlangeVertrag(akteur, id);
  const { mietzeitBestaetigt } = pruefe(endeSchema, eingabe);
  return db.$transaction(async (tx) => {
    const a = await tx.aufhebungsvertrag.findUniqueOrThrow({ where: { id }, select: { status: true, angaben: true, exemplar: { select: { dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true } } } });
    if (vertragsZustand(a.status, a.exemplar).zustand !== "unterschrieben") throw new RegelFehler(MELDUNG_NICHT_UNTERSCHRIEBEN);
    const ende = aufhebungWerte(leseAufhebung(a.angaben)).werte.ende;
    if (!ende) throw new RegelFehler("Im Aufhebungsvertrag fehlt das Ende.");
    await setzeMietendeInTx(tx, akteur, mietverhaeltnisId, { ende, mietzeitBestaetigt, anlass: { aufhebungsvertragId: id } });
    await tx.aufhebungsvertrag.update({ where: { id }, data: { gesetztesEnde: ende } });
    await auditEintrag(tx, akteur, "ende-uebernehmen", "Aufhebungsvertrag", id, { mietverhaeltnisId, ende: formatiereDatum(ende) });
    return { mietverhaeltnisId, ende };
  });
}
