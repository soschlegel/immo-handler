// Kündigungen eines Mietverhältnisses erfassen (Paket „kuendigung“). Regeln: src/lib/kuendigung/regeln.ts (Ablauf, Mietende)
// und frist.ts (Fristberechnung). Bestätigen, Zurücknehmen und das Schreiben an die Mieter: ./kuendigung-ablauf.ts.
//
// Rechte: lesen und die Frist prüfen ab VIEWER, erfassen und ändern ab EDITOR (auch per Key, dann nur mit `dokumentId`),
// löschen ab EDITOR nur in der Web-Oberfläche. Die App erzeugt nie ein Kündigungsschreiben.
// Solange eine Kündigung nur erfasst ist, rechnet die App ihr Ende bei jedem Aufruf neu; beim Bestätigen wird es festgehalten.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { berechneKuendigung, type FristErgebnis } from "@/lib/kuendigung/frist";
import { begruendungFehlt, bestaetigungHinweis, geltendesEnde, KUENDIGUNG_ARTEN, KUENDIGUNG_FORMEN, KUENDIGUNG_VON, kuendigungHinweise, VON_GENITIV, weichtAb } from "@/lib/kuendigung/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { pruefeDokumentDatei } from "@/server/dokument-datei";
import { andereOffene, ladeOffeneKuendigungen, type OffeneKuendigung } from "@/server/kuendigung/offene";
import { mitAbgelegterDatei } from "./beleg-buchung";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { erzeugeDokument, pruefeNeuesDokument, verlangeDokumentImBereich, type AbgelegteDatei, type HochgeladeneDatei } from "./dokumente";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumOpt, datumPflicht, ganzzahlOpt, optText } from "./schemata";

export const UNBEKANNT_KUENDIGUNG = "Diese Kündigung gibt es nicht.";
const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_SCHON_OFFEN = "Von dieser Seite ist an diesem Mietverhältnis schon eine Kündigung erfasst. Bitte sie ändern oder zuerst zurücknehmen.";
export const MELDUNG_NUR_NOTIZ = "Nach dem Bestätigen oder Zurücknehmen lassen sich nur noch Notiz und Dokument ändern. Für andere Angaben die Kündigung zurücknehmen und neu erfassen.";
const MELDUNG_DOKUMENT_ORT = "Bitte ein Dokument dieses Mietverhältnisses oder seiner Einheit wählen.";
const DATEI_FELD = "datei";

const angabenSchema = z.object({
  von: z.enum(KUENDIGUNG_VON, { error: `Bitte angeben, wer gekündigt hat: ${KUENDIGUNG_VON.join(", ")}.` }),
  art: z.enum(KUENDIGUNG_ARTEN, { error: `Bitte eine Art wählen: ${KUENDIGUNG_ARTEN.join(", ")}.` }),
  form: z.enum(KUENDIGUNG_FORMEN, { error: `Bitte eine Form wählen: ${KUENDIGUNG_FORMEN.join(", ")}.` }),
  grund: optText(500),
  datumSchreiben: datumOpt(),
  zugangAm: datumPflicht("Bitte angeben, wann die Kündigung zugegangen ist."),
  gekuendigtZum: datumOpt(),
  ueberlassenAm: datumOpt(),
  festgelegtesEnde: datumOpt(),
  abweichungBegruendung: optText(500),
  notiz: optText(2000),
  /** fehlt = bleibt, leer = kein Dokument */
  dokumentId: optText(60).optional(),
});
type Angaben = z.output<typeof angabenSchema>;

/** „Prüfen ohne zu speichern“: nur, was die Frist braucht. */
const pruefSchema = angabenSchema.pick({ von: true, art: true, zugangAm: true, gekuendigtZum: true, ueberlassenAm: true }).extend({
  art: z.enum(KUENDIGUNG_ARTEN, { error: `Bitte eine Art wählen: ${KUENDIGUNG_ARTEN.join(", ")}.` }).default("ORDENTLICH"),
});

const MV_AUSWAHL = {
  id: true,
  wohnungId: true,
  beginn: true,
  ende: true,
  kuendigungsfristMieterMonate: true,
  kuendigungsausschlussBis: true,
  wohnung: { select: { art: true } },
  _count: { select: { mieter: true } },
} as const satisfies Prisma.MietverhaeltnisSelect;
type Mv = Prisma.MietverhaeltnisGetPayload<{ select: typeof MV_AUSWAHL }>;

const AUSWAHL = {
  id: true,
  version: true,
  mietverhaeltnisId: true,
  von: true,
  art: true,
  form: true,
  grund: true,
  datumSchreiben: true,
  zugangAm: true,
  gekuendigtZum: true,
  ueberlassenAm: true,
  festgelegtesEnde: true,
  abweichungBegruendung: true,
  status: true,
  berechnetesEnde: true,
  rechenweg: true,
  gesetztesEnde: true,
  vorigesEnde: true,
  bestaetigtUm: true,
  vorigesAusAnderer: true,
  bestaetigtAm: true,
  zurueckgenommenAm: true,
  notiz: true,
  dokumentId: true,
  bestaetigungDokumentId: true,
  bestaetigungEnde: true,
  erstelltAm: true,
  geaendertAm: true,
  dokument: { select: { id: true, titel: true } },
  bestaetigungDokument: { select: { id: true, titel: true } },
} as const satisfies Prisma.KuendigungSelect;
type Roh = Prisma.KuendigungGetPayload<{ select: typeof AUSWAHL }>;

async function ladeMv(client: Tx | typeof db, id: string): Promise<Mv> {
  const mv = await client.mietverhaeltnis.findUnique({ where: { id }, select: MV_AUSWAHL });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return mv;
}

function rechne(mv: Mv, k: Pick<Angaben, "von" | "art" | "zugangAm" | "gekuendigtZum" | "ueberlassenAm">): FristErgebnis {
  return berechneKuendigung({ ...k, beginn: mv.beginn, einheitArt: mv.wohnung.art, vertragsfristMonate: mv.kuendigungsfristMieterMonate, ausschlussBis: mv.kuendigungsausschlussBis });
}

/** Hinweis an einer bestätigten Kündigung, wenn am Mietverhältnis ein anderes Ende steht. */
function endeHinweis(k: Roh, mv: Mv, andere: OffeneKuendigung | null): string[] {
  if (k.status !== "BESTAETIGT" || mv.ende?.getTime() === k.gesetztesEnde?.getTime()) return [];
  if (andere?.status === "BESTAETIGT" && mv.ende && andere.gesetztesEnde?.getTime() === mv.ende.getTime()) {
    return [`Das Mietende am ${formatiereDatum(mv.ende)} ergibt sich aus der Kündigung ${VON_GENITIV[andere.von]}. Nach dieser Kündigung wäre es der ${formatiereDatum(k.gesetztesEnde)}.`];
  }
  return [`Am Mietverhältnis steht inzwischen ${mv.ende ? `ein anderes Ende (${formatiereDatum(mv.ende)})` : "kein Ende mehr"}; nach dieser Kündigung wäre es der ${formatiereDatum(k.gesetztesEnde)}.`];
}

/**
 * Kündigung mit Mietende, Rechenweg und Hinweisen: solange sie nur erfasst ist gerechnet, danach wie festgehalten. `offene` =
 * alle offenen des Mietverhältnisses (Regel 6: je Seite höchstens eine, das frühere Ende gilt).
 */
function mitRechnung(k: Roh, mv: Mv, offene: readonly OffeneKuendigung[]) {
  const { rechenweg, ...rest } = k;
  const offen = k.status === "ERFASST";
  const r = rechne(mv, k);
  const berechnetesEnde = offen ? r.berechnetesEnde : k.berechnetesEnde;
  const mietende = k.gesetztesEnde ?? geltendesEnde(k, berechnetesEnde);
  const andere = andereOffene(offene, k);
  return {
    ...rest,
    berechnetesEnde,
    /** das Ende laut dieser Kündigung; am Mietverhältnis gilt das frühere beider Seiten */
    mietende,
    /** Steht dieses Ende heute am Mietverhältnis? */
    bestimmtMietende: k.status === "BESTAETIGT" && mv.ende !== null && mv.ende.getTime() === k.gesetztesEnde?.getTime(),
    /** offene Kündigung der anderen Seite */
    andere,
    /** Nennt das erzeugte Schreiben an die Mieter ein anderes Ende als das geltende? */
    bestaetigungHinweis: k.status === "BESTAETIGT" && k.bestaetigungDokumentId ? bestaetigungHinweis(k.bestaetigungEnde, mv.ende) : null,
    rechenweg: offen ? r.rechenweg : (rechenweg ?? "").split("\n").filter(Boolean),
    vorschrift: r.vorschrift,
    begruendungFehlt: offen && begruendungFehlt(k.festgelegtesEnde, r.berechnetesEnde, k.abweichungBegruendung) !== null,
    hinweise: offen
      ? [...kuendigungHinweise({ form: k.form, von: k.von, einheitArt: mv.wohnung.art, anzahlMieter: mv._count.mieter, mietende: mv.ende, eigenesEnde: mietende, andere }), ...r.hinweise]
      : endeHinweis(k, mv, andere),
  };
}
export type KuendigungAnsicht = ReturnType<typeof mitRechnung>;

/** Alle Kündigungen eines Mietverhältnisses, neueste zuerst (ab VIEWER). */
export async function listeKuendigungen(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt): Promise<KuendigungAnsicht[]> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  await zaehleFuerBlatt(blatt, () => db.kuendigung.count({ where: { mietverhaeltnisId } }));
  const [mv, offene, liste] = await Promise.all([
    ladeMv(db, mietverhaeltnisId),
    ladeOffeneKuendigungen(db, mietverhaeltnisId),
    db.kuendigung.findMany({ where: { mietverhaeltnisId }, select: AUSWAHL, orderBy: [{ zugangAm: "desc" }, { erstelltAm: "desc" }, { id: "asc" }], ...blattAbfrage(blatt) }),
  ]);
  return liste.map((k) => mitRechnung(k, mv, offene));
}

/** Lädt eine Kündigung nach der Prüfung des Orts (404 außerhalb des Bereichs). */
export async function holeKuendigung(akteur: Akteur, id: string): Promise<KuendigungAnsicht> {
  verlangeLesen(akteur);
  const k = await db.kuendigung.findUnique({ where: { id }, select: AUSWAHL });
  if (!k) throw new NichtGefundenFehler(UNBEKANNT_KUENDIGUNG);
  await verlangeOrt(akteur, { mietverhaeltnisId: k.mietverhaeltnisId }, "lesen", UNBEKANNT_KUENDIGUNG);
  return mitRechnung(k, await ladeMv(db, k.mietverhaeltnisId), await ladeOffeneKuendigungen(db, k.mietverhaeltnisId));
}

/** Frist und Mietende rechnen, ohne etwas zu speichern (auch für einen künftigen Zugang). */
export async function pruefeKuendigungsfrist(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const d = pruefe(pruefSchema, eingabe);
  return { ...rechne(await ladeMv(db, mietverhaeltnisId), d), ...d };
}

/** Fachregeln der Eingabe; sammelt alle Feldfehler. Liefert die zu speichernden Felder (ohne Dokument). */
function pruefeAngaben(d: Angaben, mv: Mv) {
  const f: Record<string, string> = {};
  const stichtag = heute();
  if (d.zugangAm.getTime() > stichtag.getTime()) f.zugangAm = "Der Zugang darf nicht in der Zukunft liegen.";
  if (d.datumSchreiben && d.datumSchreiben.getTime() > d.zugangAm.getTime()) f.datumSchreiben = "Das Schreiben kann nicht nach dem Zugang datiert sein.";
  const ueberlassenAm = d.von === "VERMIETER" ? d.ueberlassenAm : null;
  if (ueberlassenAm && ueberlassenAm.getTime() > d.zugangAm.getTime()) f.ueberlassenAm = "Die Überlassung liegt nach dem Zugang der Kündigung.";
  if (d.festgelegtesEnde && d.festgelegtesEnde.getTime() < mv.beginn.getTime()) f.festgelegtesEnde = "Das Ende darf nicht vor dem Beginn liegen.";
  const berechnet = rechne(mv, { ...d, ueberlassenAm }).berechnetesEnde;
  const fehlt = begruendungFehlt(d.festgelegtesEnde, berechnet, d.abweichungBegruendung);
  if (fehlt) f.abweichungBegruendung = fehlt;
  if (Object.keys(f).length > 0) throw new EingabeFehler(f);
  const { dokumentId: _, ...felder } = d;
  void _;
  return { ...felder, ueberlassenAm, abweichungBegruendung: weichtAb(d.festgelegtesEnde, berechnet) ? d.abweichungBegruendung : null };
}

async function pruefeDokument(tx: Tx, mv: Mv, dokumentId: string) {
  const dok = await tx.dokument.findUnique({ where: { id: dokumentId }, select: { mietverhaeltnisId: true, wohnungId: true } });
  if (!dok || (dok.mietverhaeltnisId !== mv.id && dok.wohnungId !== mv.wohnungId)) throw new EingabeFehler({ dokumentId: MELDUNG_DOKUMENT_ORT });
}

/** Neues Dokument (Kategorie Korrespondenz, nie für Mieter freigegeben) aus der hochgeladenen Kündigung. */
async function legeDokumentAusDatei(tx: Tx, akteur: Akteur, mvId: string, d: Angaben, abgelegt: AbgelegteDatei): Promise<string> {
  const datum = d.datumSchreiben ?? d.zugangAm;
  const neu = pruefeNeuesDokument({ titel: `Kündigung vom ${formatiereDatum(datum)}`, kategorie: "KORRESPONDENZ", datum: datumZuEingabe(datum), mietverhaeltnisId: mvId });
  return (await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: "Kuendigung" })).id;
}

/** `arbeit` in einer Transaktion, mit `datei` samt Ablage; `neuesDokument` ist die Id des daraus angelegten Dokuments. */
async function mitDatei<T>(akteur: Akteur, mvId: string, d: Angaben, datei: HochgeladeneDatei | null, arbeit: (tx: Tx, neuesDokument: string | null) => Promise<T>): Promise<T> {
  if (datei && d.dokumentId) throw new EingabeFehler({ dokumentId: "Bitte entweder eine Datei hochladen oder ein abgelegtes Dokument wählen, nicht beides." });
  if (d.dokumentId) await verlangeDokumentImBereich(akteur, d.dokumentId, "lesen");
  try {
    if (!datei) return await db.$transaction((tx) => arbeit(tx, null));
    const mimeTyp = pruefeDokumentDatei(datei, DATEI_FELD);
    return await mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => arbeit(tx, await legeDokumentAusDatei(tx, akteur, mvId, d, abgelegt)));
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new RegelFehler(MELDUNG_SCHON_OFFEN);
    throw fehler;
  }
}

/** Erfasst eine Kündigung (Zustand „erfasst“), je Seite höchstens eine offene; das Mietende ändert sich erst mit dem Bestätigen. */
export async function legeKuendigungAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, datei: HochgeladeneDatei | null = null) {
  verlangeSchreiben(akteur);
  const d = pruefe(angabenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const id = await mitDatei(akteur, mietverhaeltnisId, d, datei, async (tx, neuesDokument) => {
    const mv = await ladeMv(tx, mietverhaeltnisId);
    const felder = pruefeAngaben(d, mv);
    if ((await tx.kuendigung.count({ where: { mietverhaeltnisId, von: d.von, status: { not: "ZURUECKGENOMMEN" } } })) > 0) throw new RegelFehler(MELDUNG_SCHON_OFFEN);
    if (d.dokumentId) await pruefeDokument(tx, mv, d.dokumentId);
    const k = await tx.kuendigung.create({ data: { ...felder, mietverhaeltnisId, dokumentId: neuesDokument ?? d.dokumentId ?? null }, select: { id: true } });
    await auditEintrag(tx, akteur, "anlegen", "Kuendigung", k.id, { mietverhaeltnisId, von: d.von, art: d.art, zugangAm: datumZuEingabe(d.zugangAm) });
    return k.id;
  });
  return holeKuendigung(akteur, id);
}

const FESTE_FELDER = ["von", "art", "form", "grund", "datumSchreiben", "zugangAm", "gekuendigtZum", "ueberlassenAm", "festgelegtesEnde", "abweichungBegruendung"] as const;
const wert = (w: unknown) => (w instanceof Date ? w.getTime() : (w ?? null));

/** Ersetzt alle Angaben, solange die Kündigung nur erfasst ist; danach nur Notiz und Dokument (`dokumentId` fehlt = bleibt). */
export async function aendereKuendigung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, datei: HochgeladeneDatei | null = null) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(angabenSchema, eingabe);
  const alt = await db.kuendigung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT_KUENDIGUNG);
  await verlangeOrt(akteur, alt, "aendern", UNBEKANNT_KUENDIGUNG);
  await mitDatei(akteur, alt.mietverhaeltnisId, d, datei, async (tx, neuesDokument) => {
    const mv = await ladeMv(tx, alt.mietverhaeltnisId);
    const stand = await tx.kuendigung.findUnique({ where: { id } });
    if (!stand) throw new NichtGefundenFehler(UNBEKANNT_KUENDIGUNG);
    const offen = stand.status === "ERFASST";
    if (!offen && FESTE_FELDER.some((f) => wert(stand[f]) !== wert(d[f]))) throw new RegelFehler(MELDUNG_NUR_NOTIZ);
    const felder = offen ? pruefeAngaben(d, mv) : { notiz: d.notiz };
    if (d.dokumentId) await pruefeDokument(tx, mv, d.dokumentId);
    const dokumentId = neuesDokument ?? d.dokumentId;
    const { count } = await tx.kuendigung.updateMany({
      where: { id, version, status: stand.status },
      data: { ...felder, ...(dokumentId !== undefined ? { dokumentId } : {}), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.kuendigung.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_KUENDIGUNG);
    await auditEintrag(tx, akteur, "aendern", "Kuendigung", id, { mietverhaeltnisId: mv.id, status: stand.status, zugangAm: datumZuEingabe(d.zugangAm) });
  });
  return holeKuendigung(akteur, id);
}

/** Löscht eine nicht bestätigte Kündigung (Fehleingabe). Dokument und Aufgaben bleiben. Nur in der Web-Oberfläche. */
export async function loescheKuendigung(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const alt = await db.kuendigung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT_KUENDIGUNG);
  await verlangeOrt(akteur, alt, "aendern", UNBEKANNT_KUENDIGUNG);
  await db.$transaction(async (tx) => {
    const { count } = await tx.kuendigung.deleteMany({ where: { id, status: { not: "BESTAETIGT" } } });
    if (count === 0) throw new RegelFehler("Eine bestätigte Kündigung lässt sich nicht löschen. Bitte zuerst „Zurücknehmen“.");
    await auditEintrag(tx, akteur, "loeschen", "Kuendigung", id, { mietverhaeltnisId: alt.mietverhaeltnisId });
  });
  return { mietverhaeltnisId: alt.mietverhaeltnisId };
}

const regelnSchema = z.object({
  kuendigungsfristMieterMonate: ganzzahlOpt(1, 12, "Bitte ganze Monate von 1 bis 12 angeben."),
  kuendigungsausschlussBis: datumOpt(),
});

/** Vereinbarte kürzere Frist des Mieters und Kündigungsausschluss bzw. Mindestmietzeit am Mietverhältnis (ab EDITOR). */
export async function setzeKuendigungsregeln(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(regelnSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const { count } = await tx.mietverhaeltnis.updateMany({ where: { id: mietverhaeltnisId, version }, data: { ...d, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { id: true } }), MV_UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Mietverhaeltnis", mietverhaeltnisId, {
      kuendigungsfristMieterMonate: d.kuendigungsfristMieterMonate,
      kuendigungsausschlussBis: d.kuendigungsausschlussBis ? datumZuEingabe(d.kuendigungsausschlussBis) : null,
    });
  });
}

/** Dokumente am Mietverhältnis und an der Einheit, die als Kündigungsschreiben wählbar sind, neueste zuerst (ab EDITOR). */
export async function waehlbareKuendigungsDokumente(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const mv = await ladeMv(db, mietverhaeltnisId);
  return db.dokument.findMany({
    where: {
      OR: [{ mietverhaeltnisId }, { wohnungId: mv.wohnungId }],
      kategorie: { in: ["KORRESPONDENZ", "SONSTIGES", "MIETVERTRAG"] },
      // von der App erzeugte Schreiben und Verträge sind nie die Kündigung
      kuendigungsBestaetigungen: { none: {} },
      mahnschreiben: { none: {} },
      mieterhoehungen: { none: {} },
      mietvertragsentwuerfe: { none: {} },
      aufhebungsvertraege: { none: {} },
    },
    select: { id: true, titel: true, datum: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
    take: 200,
  });
}
