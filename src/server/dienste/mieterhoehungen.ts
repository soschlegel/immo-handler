// Mieterhöhungsverlangen (§ 558a BGB) und Indexerklärungen (§ 557b Abs. 3 BGB) am Mietverhältnis (Paket „mieterhoehung“): prüfen
// ohne zu speichern, Schreiben als PDF erzeugen, Versand und Zugang vermerken, Ergebnis festhalten. Regeln und Mustertexte in
// src/lib/mieterhoehung/.
//
// Regeln:
// - Lesen und Prüfen ab VIEWER im Bereich, auch per Key. Erzeugen und jeden Status setzt nur ein Mensch in der Web-Sitzung ab
//   EDITOR; nichts wird verschickt.
// - Ein Schreiben entsteht nur, wenn seine Aussagen nach den eingetragenen Werten stimmen (Wartefrist, Kappungsgrenze,
//   Vergleichsmiete, Jahresfrist).
// - Die Miete ändert sich erst mit der Mietstufe: beim Verlangen nach „Zustimmung erhalten“, bei der Indexerklärung nach
//   „versendet“ mit „Neue Miete übernehmen“; Datum und Betrag sind dabei änderbar.
// - Ist der tatsächliche Zugang eingetragen, folgen Frist und Beginn der neuen Miete ihm.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, formatiereDatum, heute, leseDatum, plusTage } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { ERHOEHUNG_TEXT, ZUGANG_TAGE } from "@/lib/mieterhoehung/arten";
import { HINWEIS_DAEMPFUNG, HINWEIS_VERKETTUNG, HINWEIS_ZWISCHENWERTE, indexFehler, indexRechenweg, indexWirksamAb, indexZuFruehText, monatsText, rechneIndexmiete, zwischenMonateText, type IndexStand, type Zwischenwert } from "@/lib/mieterhoehung/indexmiete";
import { einwaende, endeEinwand, fristenNachZugang, gebietHinweis, pruefeVergleichsmieterhoehung, rechenweg, type Einwand } from "@/lib/mieterhoehung/regeln";
import { baueIndexSchreiben, baueVerlangen, MIETERHOEHUNG_VORLAGE } from "@/lib/mieterhoehung/schreiben";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { indexAus, ladeDaempfungAb, MIETANPASSUNG_AUSWAHL, type ErhoehungsGrundlage } from "@/server/mieterhoehung/laden";
import { ladeMvImBestand, MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { briefAlsPdf } from "@/server/pdf/brief";
import { verlangenAlsPdf } from "@/server/pdf/mieterhoehung";
import type { EingesetzteUnterschrift, UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { holeMietanpassung, verlangeWebSchreiben } from "./mietanpassung";
import { erhoehungErgebnisSchema, erhoehungVersandSchema, indexerklaerungSchema, pruefSchema, uebernahmeSchema, verlangenSchema } from "./mieterhoehung-schemata";
import { legeStufeInTx, MELDUNG_STUFE_DOPPELT } from "./mietstufen";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";

const UNBEKANNT = "Dieses Schreiben gibt es nicht.";
export const MELDUNG_NICHT_INDEX = "Am Mietverhältnis ist keine Indexmiete eingetragen. Bitte zuerst die Art der Mietanpassung wählen.";
export const MELDUNG_INDEXSTAND_FEHLT = "Am Mietverhältnis fehlt der Indexstand, auf dem die heutige Miete beruht. Bitte dort Monat, Wert und Basisjahr eintragen.";
export const MELDUNG_KEINE_STUFE = "Für dieses Mietverhältnis ist keine Miete eingetragen.";
export const MELDUNG_ERST_VERSAND = "Bitte zuerst den Versand vermerken.";
export const MELDUNG_SCHON_ERLEDIGT = "Zu diesem Schreiben ist schon ein Ergebnis festgehalten.";

const AUSWAHL = {
  id: true,
  mietverhaeltnisId: true,
  art: true,
  datum: true,
  zugangAngenommen: true,
  zugangAm: true,
  wirksamAb: true,
  fristBis: true,
  bisherCent: true,
  neuCent: true,
  grundlage: true,
  dokumentId: true,
  versendetAm: true,
  versandWeg: true,
  ergebnis: true,
  ergebnisAm: true,
  mietstufeId: true,
  version: true,
  erstelltAm: true,
} as const;

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

/** Schreiben eines Mietverhältnisses, neueste zuerst. */
export async function listeMieterhoehungen(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const where = { mietverhaeltnisId };
  await zaehleFuerBlatt(blatt, () => db.mieterhoehung.count({ where }));
  return db.mieterhoehung.findMany({ where, select: AUSWAHL, orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }, { id: "asc" }], ...blattAbfrage(blatt) });
}

export async function holeMieterhoehung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const m = await db.mieterhoehung.findUnique({ where: { id }, select: AUSWAHL });
  if (!m) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: m.mietverhaeltnisId }, "lesen", UNBEKANNT);
  return m;
}

// ---------------------------------------------------------------------------
// Prüfen (rechnet nur)
// ---------------------------------------------------------------------------

function rechneVergleich(g: ErhoehungsGrundlage, zugang: Date) {
  const r = pruefeVergleichsmieterhoehung({ stufen: g.stufen, zugang, flaecheHundertstelQm: g.flaecheHundertstelQm, spanne: g.spanne, gebiet: g.gebiet });
  if (!r) throw new RegelFehler(MELDUNG_KEINE_STUFE);
  return r;
}

async function rechneIndex(g: ErhoehungsGrundlage, neu: IndexStand, zugang: Date, zwischen: readonly Zwischenwert[] = []) {
  if (!g.index) throw new RegelFehler(MELDUNG_INDEXSTAND_FEHLT);
  const f = indexFehler(g.index, neu);
  if (f) throw new EingabeFehler({ [f.feld === "basisjahr" ? "indexBasisjahr" : "indexMonat"]: f.text }, f.text);
  const r = rechneIndexmiete({ stufen: g.stufen, alt: g.index, neu, zugang, daempfung: { ab: await ladeDaempfungAb(), gebiet: g.gebiet.abgesenkt }, zwischen });
  if (!r) throw new RegelFehler(MELDUNG_KEINE_STUFE);
  return { alt: g.index, r };
}

const mitEnde = (liste: Einwand[], ende: Date | null, wirksamAb: Date): Einwand[] => {
  const text = endeEinwand(ende, wirksamAb);
  return text ? [...liste, { feld: "zugang", text }] : liste;
};
const spaetereStufeHinweis = (ab: Date | null) => (ab ? `Ab ${formatiereDatum(ab)} ist schon eine Mietstufe eingetragen; bitte prüfen, ob sie danach noch stimmt.` : null);
const nurDa = (liste: (string | null)[]) => liste.filter((x): x is string => x !== null);

/**
 * Rechnet eine Mieterhöhung nach der Art des Mietverhältnisses, ohne etwas zu speichern (auch REST und MCP). Zugang ohne Angabe:
 * heute + 3 Tage.
 */
export async function pruefeMieterhoehung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  const g = await holeMietanpassung(akteur, mietverhaeltnisId);
  const d = pruefe(pruefSchema, eingabe);
  const zugang = d.zugang ?? plusTage(heute(), ZUGANG_TAGE);
  const basis = { mietverhaeltnisId, mietanpassung: g.art, zugang };
  if (g.art === "INDEXMIETE") {
    if (!d.indexMonat || !d.indexWert) {
      const fehlt = "Bitte den neuen Indexstand angeben: Monat und Wert.";
      throw new EingabeFehler({ ...(d.indexMonat ? {} : { indexMonat: fehlt }), ...(d.indexWert ? {} : { indexWert: fehlt }) }, fehlt);
    }
    const neu = { monat: d.indexMonat, wertZehntel: d.indexWert, basisjahr: d.indexBasisjahr ?? g.index?.basisjahr ?? 0 };
    const { alt, r } = await rechneIndex(g, neu, zugang, d.indexZwischenwerte);
    // Ohne die Stände an den Jahrestagen gibt es keine neue Miete (nie still die Zahl ohne Begrenzung).
    const offen = r.daempfung === "zwischenwerte-fehlen";
    const fehlend = offen ? r.zwischenMonate.filter((m) => !d.indexZwischenwerte.some((z) => z.monat.getTime() === m.getTime())) : [];
    return {
      ...basis,
      verfahren: "INDEX" as const,
      ergebnis: { ...r, neuCent: offen ? null : r.neuCent, angewendetBp: offen ? null : r.angewendetBp },
      /** Monate („JJJJ-MM“), deren Indexstand noch fehlt */
      fehlendeIndexstaende: fehlend.map((m) => datumZuEingabe(m).slice(0, 7)),
      schritte: indexRechenweg(r, alt, neu, zugang),
      einwaende: mitEnde(r.zuFrueh ? [{ feld: "zugang", text: indexZuFruehText(r) }] : [], g.ende, r.wirksamAb),
      hinweise: nurDa([HINWEIS_DAEMPFUNG, offen ? `${HINWEIS_ZWISCHENWERTE} Es fehlen: ${fehlend.map(monatsText).join(", ")}.` : null, r.jahre.length > 0 ? HINWEIS_VERKETTUNG : null, gebietHinweis(g.gebiet, zugang), spaetereStufeHinweis(r.spaetereStufe)]),
    };
  }
  if (g.ausschluss558) return { ...basis, verfahren: "KEINES" as const, ergebnis: null, schritte: [], einwaende: [{ feld: "zugang" as const, text: g.ausschluss558 }], hinweise: [] };
  const r = rechneVergleich(g, zugang);
  return {
    ...basis,
    verfahren: "VERGLEICHSMIETE" as const,
    ergebnis: r,
    schritte: rechenweg(r, zugang),
    einwaende: mitEnde(einwaende(r, d.neueMiete), g.ende, r.wirksamAb),
    hinweise: nurDa([gebietHinweis(g.gebiet, zugang), spaetereStufeHinweis(r.spaetereStufe)]),
  };
}

// ---------------------------------------------------------------------------
// Schreiben erzeugen
// ---------------------------------------------------------------------------

function pruefeDaten(d: { datum: Date | null; zugang: Date | null }) {
  const datum = d.datum ?? heute();
  const zugang = d.zugang ?? plusTage(datum, ZUGANG_TAGE);
  if (zugang.getTime() < datum.getTime()) throw new EingabeFehler({ zugang: "Der Zugang kann nicht vor dem Datum des Schreibens liegen." });
  return { datum, zugang };
}

/** Einwände als Feldfehler; mehrere je Feld hintereinander. */
function wirfEinwaende(liste: Einwand[]) {
  if (liste.length === 0) return;
  const felder: Record<string, string> = {};
  for (const e of liste) felder[e.feld] = felder[e.feld] ? `${felder[e.feld]} ${e.text}` : e.text;
  throw new EingabeFehler(felder, liste[0].text);
}

async function legeSchreibenAb(
  akteur: Akteur,
  mietverhaeltnisId: string,
  pdf: Buffer,
  brief: Awaited<ReturnType<typeof briefDaten>>,
  daten: Omit<Prisma.MieterhoehungUncheckedCreateInput, "mietverhaeltnisId" | "dokumentId"> & { art: "VERGLEICHSMIETE" | "INDEX"; datum: Date; wirksamAb: Date },
  unterschrift?: EingesetzteUnterschrift,
) {
  const name = ERHOEHUNG_TEXT[daten.art];
  return mitSchreibenAmMv(
    akteur,
    mietverhaeltnisId,
    pdf,
    {
      titel: `${name} vom ${formatiereDatum(daten.datum)} – ${brief.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `${dateinameTeil(name)}_${dateinameTeil(brief.mietsache.bezeichnung)}_${formatiereDatum(daten.datum).replace(/\./g, "-")}.pdf`,
      datum: daten.datum,
      objektArt: "Mieterhoehung",
      vorlage: MIETERHOEHUNG_VORLAGE.version,
      unterschrift,
    },
    async (tx, dokumentId) => {
      const m = await tx.mieterhoehung.create({ data: { ...daten, mietverhaeltnisId, dokumentId }, select: AUSWAHL });
      await auditEintrag(tx, akteur, "anlegen", "Mieterhoehung", m.id, {
        mietverhaeltnisId,
        art: m.art,
        datum: datumZuEingabe(m.datum),
        wirksamAb: datumZuEingabe(m.wirksamAb),
        bisherCent: m.bisherCent,
        neuCent: m.neuCent,
      });
      return { objektId: m.id, wert: { id: m.id, neuCent: m.neuCent, wirksamAb: m.wirksamAb, fristBis: m.fristBis } };
    },
  );
}

/** Mieterhöhungsverlangen als PDF (nur Web-Sitzung ab EDITOR). */
export async function erstelleVerlangen(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  verlangeWebSchreiben(akteur);
  const d = pruefe(verlangenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  await ladeMvImBestand(db, mietverhaeltnisId);
  const g = await holeMietanpassung(akteur, mietverhaeltnisId);
  if (g.ausschluss558) throw new RegelFehler(g.ausschluss558);
  const { datum, zugang } = pruefeDaten(d);
  const r = rechneVergleich(g, zugang);
  const flaeche = g.flaecheHundertstelQm;
  if (!flaeche) throw new RegelFehler("An der Einheit fehlt die Wohnfläche; ohne sie lässt sich die Miete je m² nicht nennen. Bitte an der Einheit eintragen.");
  const mitWohnungen = d.begruendung === "VERGLEICHSWOHNUNGEN";
  if (!mitWohnungen && !r.vergleich) throw new RegelFehler("Es fehlt die ortsübliche Vergleichsmiete. Bitte am Wohnobjekt oder an der Einheit eintragen.");
  if (!mitWohnungen && !g.quelle?.trim()) throw new RegelFehler("Zur Vergleichsmiete fehlt die Quelle, auf die sich die Begründung stützt (z. B. Name und Jahr des Mietspiegels). Bitte dort eintragen, wo die Vergleichsmiete steht.");
  wirfEinwaende(mitEnde(einwaende(r, d.neueMiete), g.ende, r.wirksamAb));

  const brief = await briefDaten(mietverhaeltnisId, datum);
  const wohnungen = mitWohnungen ? d.vergleichswohnungen!.map((w) => ({ anschrift: w.anschrift!, flaecheHundertstelQm: Math.round(Number(w.flaeche) * 100), mieteJeQmCent: w.mieteJeQm! })) : [];
  const schreiben = baueVerlangen({
    ...brief,
    datum,
    zugang,
    zusatz: d.zusatz,
    ergebnis: r,
    neuCent: d.neueMiete,
    flaecheHundertstelQm: flaeche,
    begruendung: d.begruendung,
    spanne: g.spanne,
    quelle: g.quelle,
    stand: g.stand,
    einordnung: d.einordnung,
    qualifizierteAngaben: d.qualifizierteAngaben,
    vergleichswohnungen: wohnungen,
    kappungQuelle: g.gebiet.quelle,
  });
  const unterschrift = await einsetzer?.lade("MIETERHOEHUNG", brief.absenderIds);
  return legeSchreibenAb(akteur, mietverhaeltnisId, await verlangenAlsPdf(schreiben, { unterschrift: unterschrift?.bild }), brief, {
    art: "VERGLEICHSMIETE",
    datum,
    zugangAngenommen: zugang,
    wirksamAb: r.wirksamAb,
    fristBis: r.fristBis,
    bisherCent: r.bisherCent,
    neuCent: d.neueMiete,
    // Anschriften der Vergleichswohnungen stehen nur im PDF.
    grundlage: {
      begruendung: d.begruendung,
      flaecheHundertstelQm: flaeche,
      vergleichJeQmCent: r.vergleich?.qmCent ?? null,
      hoechstVergleichCent: r.vergleich?.hoechstCent ?? null,
      hoechstKappungCent: r.kappung.hoechstCent,
      kappungBp: r.kappung.grenzeBp,
      ausgangCent: r.kappung.ausgangCent,
      letzteErhoehung: datumZuEingabe(r.letzteErhoehung.ab),
      fruehesterZugang: datumZuEingabe(r.fruehesterZugang),
    },
  }, unterschrift);
}

/** Erklärung „Anpassung der Miete nach dem Verbraucherpreisindex“ als PDF (nur Web-Sitzung ab EDITOR). */
export async function erstelleIndexerklaerung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  verlangeWebSchreiben(akteur);
  const d = pruefe(indexerklaerungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  await ladeMvImBestand(db, mietverhaeltnisId);
  const g = await holeMietanpassung(akteur, mietverhaeltnisId);
  if (g.art !== "INDEXMIETE") throw new RegelFehler(MELDUNG_NICHT_INDEX);
  const { datum, zugang } = pruefeDaten(d);
  const neu: IndexStand = { monat: d.indexMonat!, wertZehntel: d.indexWert!, basisjahr: d.indexBasisjahr! };
  const { alt, r } = await rechneIndex(g, neu, zugang, d.indexZwischenwerte);
  wirfEinwaende(mitEnde(r.zuFrueh ? [{ feld: "zugang", text: indexZuFruehText(r) }] : [], g.ende, r.wirksamAb));
  if (r.daempfung === "zwischenwerte-fehlen") throw new EingabeFehler({ indexZwischenwerte: `Bitte den Indexstand für ${zwischenMonateText(r)} angeben.` }, HINWEIS_ZWISCHENWERTE);
  if (r.neuCent === r.bisherCent) throw new EingabeFehler({ indexWert: "Mit diesem Indexstand ändert sich die Miete nicht." });

  const brief = await briefDaten(mietverhaeltnisId, datum);
  const schreiben = baueIndexSchreiben({ ...brief, datum, zugang, zusatz: d.zusatz, ergebnis: r, alt, neu });
  const stand = (s: IndexStand) => ({ monat: datumZuEingabe(s.monat), wertZehntel: s.wertZehntel, basisjahr: s.basisjahr });
  const unterschrift = await einsetzer?.lade("INDEXERKLAERUNG", brief.absenderIds);
  return legeSchreibenAb(akteur, mietverhaeltnisId, await briefAlsPdf(schreiben, { thema: ERHOEHUNG_TEXT.INDEX, unterschrift: unterschrift?.bild }), brief, {
    art: "INDEX",
    datum,
    zugangAngenommen: zugang,
    wirksamAb: r.wirksamAb,
    fristBis: null,
    bisherCent: r.bisherCent,
    neuCent: r.neuCent,
    grundlage: {
      indexAlt: stand(alt),
      indexNeu: stand(neu),
      aenderungBp: r.aenderungBp,
      angewendetBp: r.angewendetBp,
      daempfung: r.daempfung,
      ...(r.jahre.length > 0 ? { zwischenwerte: d.indexZwischenwerte.filter((z) => r.zwischenMonate.some((m) => m.getTime() === z.monat.getTime())).map((z) => ({ monat: datumZuEingabe(z.monat), wertZehntel: z.wertZehntel })) } : {}),
      letzteAenderung: datumZuEingabe(r.letzteAenderung.ab),
      fruehesterZugang: datumZuEingabe(r.fruehesterZugang),
    },
  }, unterschrift);
}

// ---------------------------------------------------------------------------
// Verlauf
// ---------------------------------------------------------------------------

async function ladeZumAendern(akteur: Akteur, id: string) {
  const m = await db.mieterhoehung.findUnique({ where: { id }, select: AUSWAHL });
  if (!m) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: m.mietverhaeltnisId }, "aendern", UNBEKANNT);
  return m;
}

async function aendere(tx: Tx, id: string, version: number, data: Prisma.MieterhoehungUncheckedUpdateManyInput) {
  const { count } = await tx.mieterhoehung.updateMany({ where: { id, version }, data: { ...data, version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.mieterhoehung.findUnique({ where: { id } }), UNBEKANNT);
}

/** Versand und Zugang vermerken oder ändern, solange kein Ergebnis festgehalten ist. Verschickt nichts. */
export async function vermerkeErhoehungVersand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeWebSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(erhoehungVersandSchema, eingabe);
  const m = await ladeZumAendern(akteur, id);
  if (m.ergebnis) throw new RegelFehler(MELDUNG_SCHON_ERLEDIGT);
  if (d.versendetAm.getTime() < m.datum.getTime()) throw new EingabeFehler({ versendetAm: `Das Schreiben ist vom ${formatiereDatum(m.datum)}.` });
  if (d.zugangAm && d.zugangAm.getTime() < d.versendetAm.getTime()) throw new EingabeFehler({ zugangAm: "Der Zugang kann nicht vor dem Versand liegen." });
  const zugang = d.zugangAm ?? m.zugangAngenommen;
  const fristen = m.art === "VERGLEICHSMIETE" ? fristenNachZugang(zugang) : { fristBis: null, wirksamAb: indexWirksamAb(zugang) };
  const frueh = leseDatum(String((m.grundlage as { fruehesterZugang?: unknown }).fruehesterZugang ?? ""));
  const hinweise = [
    ...(fristen.wirksamAb.getTime() !== m.wirksamAb.getTime() ? [`Nach dem Zugang gilt die neue Miete ab ${formatiereDatum(fristen.wirksamAb)}${fristen.fristBis ? `, Zustimmungsfrist bis ${formatiereDatum(fristen.fristBis)}` : ""}; bitte mit dem Schreiben vergleichen.`] : []),
    ...(frueh && zugang.getTime() < frueh.getTime() ? [`Der Zugang liegt vor dem ${formatiereDatum(frueh)}, dem frühesten Tag nach der Wartefrist.`] : []),
  ];
  return db.$transaction(async (tx) => {
    await aendere(tx, id, version, { versendetAm: d.versendetAm, versandWeg: d.versandWeg, zugangAm: d.zugangAm, ...fristen });
    await auditEintrag(tx, akteur, "versendet", "Mieterhoehung", id, {
      mietverhaeltnisId: m.mietverhaeltnisId,
      versendetAm: datumZuEingabe(d.versendetAm),
      versandWeg: d.versandWeg,
      zugangAm: datumZuEingabe(d.zugangAm) || null,
    });
    return { mieterhoehung: await tx.mieterhoehung.findUniqueOrThrow({ where: { id }, select: AUSWAHL }), hinweise };
  });
}

/**
 * Verlangen: „Zustimmung erhalten“; Index: „Neue Miete übernehmen“ (erst nach dem Versand). Legt die Mietstufe an (Vorauszahlung wie
 * bisher) und schreibt bei Index den Indexstand am Mietverhältnis fort.
 */
export async function uebernimmMieterhoehung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeWebSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  const m = await ladeZumAendern(akteur, id);
  if (m.ergebnis) throw new RegelFehler(MELDUNG_SCHON_ERLEDIGT);
  if (!m.versendetAm) throw new RegelFehler(MELDUNG_ERST_VERSAND);
  if (d.kaltmiete <= 0) throw new EingabeFehler({ kaltmiete: "Bitte die neue Kaltmiete angeben." });
  const verlangen = m.art === "VERGLEICHSMIETE";
  if (verlangen && !d.zustimmungAm) throw new EingabeFehler({ zustimmungAm: "Bitte das Datum der Zustimmung angeben." });
  if (verlangen && d.zustimmungAm!.getTime() > heute().getTime()) throw new EingabeFehler({ zustimmungAm: "Das Datum liegt in der Zukunft." });
  const am = verlangen ? d.zustimmungAm! : heute();
  const stufeAnlegen = d.stufeAnlegen !== false;
  try {
    return await db.$transaction(async (tx) => {
      // Zuerst die Version: ein zweiter Klick findet nichts mehr und legt keine zweite Stufe an.
      await aendere(tx, id, version, { ergebnis: verlangen ? "ZUGESTIMMT" : "UEBERNOMMEN", ergebnisAm: am });
      const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId: m.mietverhaeltnisId } });
      const hinweise: string[] = [];
      if (stufeAnlegen) {
        const stufe = await legeStufeInTx(tx, akteur, m.mietverhaeltnisId, {
          gueltigAb: d.gueltigAb,
          kaltmiete: d.kaltmiete,
          nebenkostenVorauszahlung: stufeAm(stufen, d.gueltigAb)?.nebenkostenVorauszahlungCent ?? null,
          grund: verlangen ? "VERGLEICHSMIETE" : "INDEX",
          notiz: `${ERHOEHUNG_TEXT[m.art]} vom ${formatiereDatum(m.datum)}${verlangen ? `, Zustimmung am ${formatiereDatum(am)}` : ""}`,
        });
        await tx.mieterhoehung.update({ where: { id }, data: { mietstufeId: stufe.id } });
        const spaeter = stufen.filter((x) => x.gueltigAb.getTime() > d.gueltigAb.getTime()).sort((a, b) => a.gueltigAb.getTime() - b.gueltigAb.getTime())[0];
        if (spaeter) hinweise.push(`Übernommen. Ab ${formatiereDatum(spaeter.gueltigAb)} steht schon eine spätere Stufe mit ${euroText(spaeter.kaltmieteCent)} Kaltmiete; bitte prüfen, ob sie noch stimmt.`);
      }
      if (!verlangen) await schreibeIndexFort(tx, akteur, m.mietverhaeltnisId, m.grundlage);
      await auditEintrag(tx, akteur, verlangen ? "zustimmung" : "uebernehmen", "Mieterhoehung", id, {
        mietverhaeltnisId: m.mietverhaeltnisId,
        am: datumZuEingabe(am),
        stufeAngelegt: stufeAnlegen,
        ...(stufeAnlegen ? { gueltigAb: datumZuEingabe(d.gueltigAb), kaltmieteCent: d.kaltmiete } : {}),
      });
      return { mieterhoehung: await tx.mieterhoehung.findUniqueOrThrow({ where: { id }, select: AUSWAHL }), hinweise };
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ gueltigAb: `${MELDUNG_STUFE_DOPPELT} Danach hier „Mietstufe jetzt anlegen“ abwählen.` });
    throw fehler;
  }
}

const standSchema = z.object({ monat: z.string(), wertZehntel: z.number().int().positive(), basisjahr: z.number().int() });

/** Neuer Indexstand der Erklärung am Mietverhältnis; ein inzwischen eingetragener jüngerer Stand bleibt. */
async function schreibeIndexFort(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, grundlage: Prisma.JsonValue) {
  const neu = standSchema.parse((grundlage as { indexNeu?: unknown }).indexNeu);
  const monat = leseDatum(neu.monat)!;
  const jetzt = await tx.mietanpassung.findUnique({ where: { mietverhaeltnisId }, select: { id: true, ...MIETANPASSUNG_AUSWAHL } });
  const alt = indexAus(jetzt);
  if (!jetzt || (alt && alt.monat.getTime() >= monat.getTime())) return;
  await tx.mietanpassung.update({ where: { mietverhaeltnisId }, data: { indexMonat: monat, indexWertZehntel: neu.wertZehntel, indexBasisjahr: neu.basisjahr, version: { increment: 1 } } });
  await auditEintrag(tx, akteur, "aendern", "Mietanpassung", jetzt.id, { mietverhaeltnisId, indexMonat: neu.monat, indexWertZehntel: neu.wertZehntel, indexBasisjahr: neu.basisjahr });
}

/** Gegenstück beim Zurücknehmen: steht noch der Stand dieser Erklärung am Mietverhältnis, gilt wieder der vorige. */
async function nimmIndexZurueck(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, grundlage: Prisma.JsonValue) {
  const { indexAlt, indexNeu } = z.object({ indexAlt: standSchema, indexNeu: standSchema }).parse(grundlage);
  const jetzt = await tx.mietanpassung.findUnique({ where: { mietverhaeltnisId }, select: { id: true, ...MIETANPASSUNG_AUSWAHL } });
  if (!jetzt || datumZuEingabe(jetzt.indexMonat) !== indexNeu.monat || jetzt.indexWertZehntel !== indexNeu.wertZehntel) return;
  await tx.mietanpassung.update({ where: { mietverhaeltnisId }, data: { indexMonat: leseDatum(indexAlt.monat), indexWertZehntel: indexAlt.wertZehntel, indexBasisjahr: indexAlt.basisjahr, version: { increment: 1 } } });
  await auditEintrag(tx, akteur, "aendern", "Mietanpassung", jetzt.id, { mietverhaeltnisId, indexMonat: indexAlt.monat, indexWertZehntel: indexAlt.wertZehntel, indexBasisjahr: indexAlt.basisjahr });
}

/** „Abgelehnt“ (nur Verlangen) oder „zurückgezogen“; an der Miete ändert sich nichts. */
export async function setzeErhoehungErgebnis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeWebSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(erhoehungErgebnisSchema, eingabe);
  const m = await ladeZumAendern(akteur, id);
  if (m.ergebnis) throw new RegelFehler(MELDUNG_SCHON_ERLEDIGT);
  if (d.ergebnis === "ABGELEHNT" && m.art === "INDEX") throw new RegelFehler("Eine Indexerklärung braucht keine Zustimmung; sie kann nur zurückgezogen werden.");
  if (d.ergebnis === "ABGELEHNT" && !m.versendetAm) throw new RegelFehler(MELDUNG_ERST_VERSAND);
  return db.$transaction(async (tx) => {
    await aendere(tx, id, version, { ergebnis: d.ergebnis, ergebnisAm: d.datum });
    await auditEintrag(tx, akteur, d.ergebnis === "ABGELEHNT" ? "ablehnung" : "zurueckziehen", "Mieterhoehung", id, { mietverhaeltnisId: m.mietverhaeltnisId, am: datumZuEingabe(d.datum) });
    return tx.mieterhoehung.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
  });
}

/** Ergebnis zurücknehmen (Fehlklick), solange keine Mietstufe daran hängt. */
export async function nimmErhoehungErgebnisZurueck(akteur: Akteur, id: string, baseVersion: unknown) {
  verlangeWebSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const m = await ladeZumAendern(akteur, id);
  if (!m.ergebnis) throw new RegelFehler("Zu diesem Schreiben ist noch kein Ergebnis festgehalten.");
  if (m.mietstufeId) throw new RegelFehler("Zu diesem Schreiben gehört eine Mietstufe. Bitte zuerst die Stufe in der Karte „Miete“ löschen.");
  return db.$transaction(async (tx) => {
    await aendere(tx, id, version, { ergebnis: null, ergebnisAm: null });
    if (m.ergebnis === "UEBERNOMMEN") await nimmIndexZurueck(tx, akteur, m.mietverhaeltnisId, m.grundlage);
    await auditEintrag(tx, akteur, "ergebnis-zuruecknehmen", "Mieterhoehung", id, { mietverhaeltnisId: m.mietverhaeltnisId, vorher: m.ergebnis });
    return tx.mieterhoehung.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
  });
}
