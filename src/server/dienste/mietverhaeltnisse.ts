import type { StatusFilter } from "@/lib/objekt-status";
import { anWohnungStatusBedingung } from "@/server/access/bestand";
import { formatiereDatum, heute } from "@/lib/datum";
import { kontoStartFuerSpeichern } from "@/lib/mietkonto/konto-ab";
import { endeVorBeginn, type Zeitraum } from "@/lib/zeitraum";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt, verlangeZusatzrecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { pruefeBelegung } from "./belegung";
import { listeKontakte } from "./kontakte";
import { fuehreMieteNach, gleicheStufenMitMietverhaeltnisAb } from "./mietstufen";
import { aktuellBedingung, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { beendenSchema, einzugAufgabeSchema, mietverhaeltnisSchema, type MietverhaeltnisDaten } from "./schemata";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { verlangeMietzeitBestaetigung } from "./versand-mietzeit";
import { legeWgbAufgabeAnInTx } from "./wgb-aufgabe";

const UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

/**
 * Mietverhältnisse (optional einer Wohnung) mit Wohnung und Mietern, neueste zuerst.
 * `aktuell`: true → nur aktuelle, false → nur nicht aktuelle (frühere und künftige).
 */
export async function listeMietverhaeltnisse(
  akteur: Akteur,
  filter: { wohnungId?: string; aktuell?: boolean; status?: StatusFilter } = {},
  blatt?: Blatt,
) {
  verlangeLesen(akteur);
  const bedingung = aktuellBedingung(heute());
  const sicht = await ladeSicht(akteur);
  const where = undBereich(
      {
        // Paket „kaufrechner“: ohne Einheit nur Mietverhältnisse im Bestand (Filter `status`), je Einheit alle.
        ...(filter.wohnungId ? { wohnungId: filter.wohnungId } : (anWohnungStatusBedingung(filter.status ?? "bestand") ?? {})),
        ...(filter.aktuell === true ? bedingung : filter.aktuell === false ? { NOT: bedingung } : {}),
      },
      anWohnungBedingung(sicht),
    );
  await zaehleFuerBlatt(blatt, () => db.mietverhaeltnis.count({ where }));
  return db.mietverhaeltnis.findMany({
    where,
    orderBy: [{ beginn: "desc" }, { erstelltAm: "desc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
    include: {
      wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      mieter: { orderBy: MIETER_REIHENFOLGE },
      mietstufen: { orderBy: { gueltigAb: "asc" } },
      mietanpassung: true,
    },
  });
}

/** Mietverhältnis mit Wohnung, Wohnobjekt, Mietern und weiteren Kontakten. */
export async function holeMietverhaeltnis(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, "lesen", UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id },
    include: {
      wohnung: { select: { id: true, art: true, bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } } } },
      mieter: { orderBy: MIETER_REIHENFOLGE },
      mietstufen: { orderBy: { gueltigAb: "asc" } },
      mietanpassung: true,
    },
  });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  return { ...mv, kontakte: await listeKontakte(akteur, { art: "mietverhaeltnis", id }) };
}

/** Überschneidungen mit anderen Mietverhältnissen und mit Selbstnutzungen der Einheit (siehe `pruefeBelegung`). */
function pruefeUeberschneidung(tx: Tx, wohnungId: string, neu: Zeitraum, ohneId?: string) {
  return pruefeBelegung(tx, wohnungId, neu, { mietverhaeltnisId: ohneId });
}

function zuPrisma(d: MietverhaeltnisDaten) {
  return {
    beginn: d.beginn,
    ende: d.ende,
    kaltmieteCent: d.kaltmiete,
    nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung,
    kautionCent: d.kaution,
    notiz: d.notiz,
    ...(d.personen !== undefined ? { personen: d.personen } : {}),
    // Paket „schreiben“: fehlt = bleibt (wie `personen`), leer = keine Angabe
    ...(d.anschriftNachAuszugStrasse !== undefined ? { anschriftNachAuszugStrasse: d.anschriftNachAuszugStrasse } : {}),
    ...(d.anschriftNachAuszugPlz !== undefined ? { anschriftNachAuszugPlz: d.anschriftNachAuszugPlz } : {}),
    ...(d.anschriftNachAuszugOrt !== undefined ? { anschriftNachAuszugOrt: d.anschriftNachAuszugOrt } : {}),
  };
}

/**
 * Paket „einstieg2“: „Konto geführt ab“ und Anfangsstand (Regeln in src/lib/mietkonto/konto-ab.ts). Fehlen beide
 * Angaben, bleibt der gespeicherte Stand (Formulare ohne die Felder löschen nichts); fehlt eine, gilt die gespeicherte.
 */
function kontoStart(d: MietverhaeltnisDaten, alt: { kontoAb: Date | null; kontoAnfangssaldoCent: number } | null) {
  if (d.kontoAb === undefined && d.kontoAnfangssaldo === undefined) return {};
  const ab = d.kontoAb === undefined ? (alt?.kontoAb ?? null) : d.kontoAb;
  const saldo = d.kontoAnfangssaldo === undefined ? (alt?.kontoAnfangssaldoCent ?? 0) : d.kontoAnfangssaldo;
  const start = kontoStartFuerSpeichern(d.beginn, ab, saldo);
  return { kontoAb: start.kontoAb, kontoAnfangssaldoCent: start.anfangssaldoCent };
}

/** Mieter-Felder ohne Id. */
function mieterFelder(m: MietverhaeltnisDaten["mieter"][number], alt?: MieterAnredeFelder & { geburtsdatum: Date | null; bisherigeAnschrift: string | null }) {
  return {
    name: m.name,
    email: m.email,
    telefon: m.telefon,
    ...anredeFelder(m, alt),
    // Paket „interessenten“: Vertragsdaten; fehlt = bleibt
    geburtsdatum: m.geburtsdatum === undefined ? (alt?.geburtsdatum ?? null) : m.geburtsdatum,
    bisherigeAnschrift: m.bisherigeAnschrift === undefined ? (alt?.bisherigeAnschrift ?? null) : m.bisherigeAnschrift,
  };
}

// Paket „schreiben2“: Anrede in Schreiben; fehlt = bleibt (ältere Aufrufe löschen nichts), eine eigene Zeile nur bei „frei“.
type MieterAnredeFelder = { anrede: "HERR" | "FRAU" | "FREI" | null; anredeNachname: string | null; anredeFrei: string | null };
function anredeFelder(m: MietverhaeltnisDaten["mieter"][number], alt?: MieterAnredeFelder): MieterAnredeFelder {
  const anrede = m.anrede === undefined ? (alt?.anrede ?? null) : m.anrede;
  const nachname = m.anredeNachname === undefined ? (alt?.anredeNachname ?? null) : m.anredeNachname;
  const frei = m.anredeFrei === undefined ? (alt?.anredeFrei ?? null) : m.anredeFrei;
  return { anrede, anredeNachname: anrede === "HERR" || anrede === "FRAU" ? nachname : null, anredeFrei: anrede === "FREI" ? frei : null };
}

const einfach = (w: string | Date | null) => (w instanceof Date ? w.getTime() : w);
const gleicheEmail = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/**
 * Gleicht die Mieterliste ab: vorhandene (mit Id) werden aktualisiert, neue angelegt, fehlende gelöscht.
 * So bleiben die Ids stabil (Mieter-Zugang hängt daran). Einen Mieter mit nicht gesperrtem Zugang entfernen
 * oder die E-Mail eines Mieters mit Zugang ändern wird abgelehnt.
 */
async function gleicheMieterAb(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, neu: MietverhaeltnisDaten["mieter"]) {
  const vorhanden = await tx.mieter.findMany({
    where: { mietverhaeltnisId },
    include: { zugang: { select: { gesperrtAm: true } } },
  });
  const nachId = new Map(vorhanden.map((m) => [m.id, m]));
  const behalten = new Set<string>();
  neu.forEach((m, i) => {
    if (!m.id) return;
    const alt = nachId.get(m.id);
    if (!alt || behalten.has(m.id)) {
      throw new EingabeFehler(
        { [`mieter.${i}.name`]: "Dieser Mieter gehört nicht (mehr) zu diesem Mietverhältnis." },
        "Die Mieterliste ist nicht mehr aktuell. Bitte die Seite neu laden.",
      );
    }
    behalten.add(m.id);
    if (alt.zugang && !gleicheEmail(alt.email, m.email)) {
      throw new EingabeFehler({
        [`mieter.${i}.email`]:
          "Mit dieser Adresse meldet sich der Mieter an. Ändern geht erst, wenn der Zugang gesperrt und entfernt ist.",
      });
    }
  });
  const entfernt = vorhanden.filter((m) => !behalten.has(m.id));
  const mitZugang = entfernt.find((m) => m.zugang && !m.zugang.gesperrtAm);
  if (mitZugang) {
    throw new RegelFehler(
      `${mitZugang.name} hat einen aktiven Zugang zum Mieter-Bereich. Bitte den Zugang zuerst sperren, dann den Mieter entfernen.`,
      "mieter",
    );
  }
  if (entfernt.length > 0) await tx.mieter.deleteMany({ where: { id: { in: entfernt.map((m) => m.id) } } });
  for (const m of neu) {
    if (m.id) {
      const alt = nachId.get(m.id)!;
      const felder = mieterFelder(m, alt);
      if ((Object.keys(felder) as (keyof typeof felder)[]).some((k) => einfach(alt[k]) !== einfach(felder[k]))) {
        await tx.mieter.update({
          where: { id: m.id },
          data: { ...felder, ...markiereEmailHerkunft(akteur, alt.email, felder.email), version: { increment: 1 } },
        });
        // Ein offener Einladungslink galt für die alte Adresse: ungültig machen.
        if (!gleicheEmail(alt.email, felder.email)) {
          await tx.mieterEinladung.deleteMany({ where: { mieterId: m.id, eingeloestAm: null } });
        }
      }
    } else {
      await tx.mieter.create({ data: { ...mieterFelder(m), ...markiereEmailHerkunft(akteur, undefined, m.email), mietverhaeltnisId } });
    }
  }
}

export async function legeMietverhaeltnisAn(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  // Paket „interessenten“: Aufgabe zum Einzug nur, wenn das Formular sie ausdrücklich verlangt (REST/MCP kennen das Feld nicht).
  const { wgbAufgabe } = pruefe(einzugAufgabeSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  return db.$transaction(async (tx) => {
    const mv = await legeMietverhaeltnisAnInTx(tx, akteur, wohnungId, daten);
    if (wgbAufgabe) await legeWgbAufgabeAnInTx(tx, akteur, mv);
    return mv;
  });
}

/** Anlegen in der Transaktion des Aufrufers, der Recht und Ort geprüft hat (Paket „interessenten“: „Als Mieter übernehmen“). */
export async function legeMietverhaeltnisAnInTx(tx: Tx, akteur: Akteur, wohnungId: string, daten: MietverhaeltnisDaten) {
  verlangeSchreiben(akteur);
  await pruefeUeberschneidung(tx, wohnungId, daten);
  const mv = await tx.mietverhaeltnis.create({
    data: { ...zuPrisma(daten), ...kontoStart(daten, null), wohnungId, mieter: { create: daten.mieter.map((m) => ({ ...mieterFelder(m), ...markiereEmailHerkunft(akteur, undefined, m.email) })) } },
  });
  // Paket „mietkonto“: die Miete wird zur ersten Stufe ab Mietbeginn.
  await gleicheStufenMitMietverhaeltnisAb(tx, mv, { kaltmieteCent: mv.kaltmieteCent, nebenkostenVorauszahlungCent: mv.nebenkostenVorauszahlungCent }, null);
  await auditEintrag(tx, akteur, "anlegen", "Mietverhaeltnis", mv.id, {
    wohnungId,
    mieter: daten.mieter.map((m) => m.name),
    ...(mv.kontoAb ? { kontoAb: formatiereDatum(mv.kontoAb), anfangssaldoCent: mv.kontoAnfangssaldoCent } : {}),
  });
  return mv;
}

/** Ändert Zeitraum, Beträge und Mieter (Mieter mit Id werden aktualisiert, ohne Id neu angelegt, fehlende gelöscht). */
export async function aendereMietverhaeltnis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const alt = await tx.mietverhaeltnis.findUnique({
      where: { id },
      select: { wohnungId: true, beginn: true, ende: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, kontoAb: true, kontoAnfangssaldoCent: true },
    });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await pruefeUeberschneidung(tx, alt.wohnungId, daten, id);
    const mietzeit = await verlangeMietzeitBestaetigung(tx, id, alt, daten, daten.mietzeitBestaetigt ?? undefined);
    const konto = kontoStart(daten, alt);
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id, version },
      data: { ...zuPrisma(daten), ...konto, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id } }), UNBEKANNT);
    // Paket „mietkonto“: Beträge ändern die heute gültige Stufe, der Beginn das Datum der ersten Stufe.
    await gleicheStufenMitMietverhaeltnisAb(
      tx,
      { id, beginn: daten.beginn, ende: daten.ende },
      { kaltmieteCent: daten.kaltmiete, nebenkostenVorauszahlungCent: daten.nebenkostenVorauszahlung },
      alt,
    );
    await gleicheMieterAb(tx, akteur, id, daten.mieter);
    const kontoGeaendert =
      konto.kontoAb !== undefined && (konto.kontoAb?.getTime() !== alt.kontoAb?.getTime() || konto.kontoAnfangssaldoCent !== alt.kontoAnfangssaldoCent);
    await auditEintrag(tx, akteur, "aendern", "Mietverhaeltnis", id, {
      mieter: daten.mieter.map((m) => m.name),
      ...(kontoGeaendert
        ? { kontoAb: konto.kontoAb ? formatiereDatum(konto.kontoAb) : null, vorherKontoAb: alt.kontoAb ? formatiereDatum(alt.kontoAb) : null, anfangssaldoCent: konto.kontoAnfangssaldoCent }
        : {}),
      ...mietzeit,
    });
    return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id } });
  });
}

/** Setzt das Enddatum. */
export async function beendeMietverhaeltnis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { ende, mietzeitBestaetigt } = pruefe(beendenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, "aendern", UNBEKANNT);
  return db.$transaction((tx) => setzeMietendeInTx(tx, akteur, id, { ende, mietzeitBestaetigt: mietzeitBestaetigt ?? undefined, version }));
}

/**
 * Der eine Weg, das Mietende allein zu ändern (Beenden; Paket „kuendigung“: Kündigung bestätigen oder zurücknehmen,
 * Aufhebungsvertrag): Reihenfolge, Belegung der Einheit, Rückfrage zu versendeten Abrechnungen, AuditLog. Den Ort prüft der
 * Aufrufer. `ende` null = kein Ende mehr; ohne `version` gilt der Stand in der Transaktion. `anlass` steht im AuditLog.
 */
export async function setzeMietendeInTx(
  tx: Tx,
  akteur: Akteur,
  id: string,
  e: { ende: Date | null; mietzeitBestaetigt: boolean | undefined; version?: number; anlass?: Record<string, string> },
) {
  verlangeSchreiben(akteur);
  const alt = await tx.mietverhaeltnis.findUnique({ where: { id }, select: { wohnungId: true, beginn: true, ende: true, version: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  const { ende } = e;
  if (endeVorBeginn({ beginn: alt.beginn, ende })) {
    throw new EingabeFehler({ ende: "Das Ende darf nicht vor dem Beginn liegen." });
  }
  await pruefeUeberschneidung(tx, alt.wohnungId, { beginn: alt.beginn, ende }, id);
  const mietzeit = await verlangeMietzeitBestaetigung(tx, id, alt, { beginn: alt.beginn, ende }, e.mietzeitBestaetigt);
  const { count } = await tx.mietverhaeltnis.updateMany({
    where: { id, version: e.version ?? alt.version },
    data: { ende, version: { increment: 1 } },
  });
  await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id } }), UNBEKANNT);
  // Paket „kuendigung“: Liegt das neue Ende vor (oder nach) einer schon begonnenen Mietstufe, gilt sofort die passende Miete.
  await fuehreMieteNach(tx, id);
  await auditEintrag(tx, akteur, ende ? "beenden" : "ende-entfernen", "Mietverhaeltnis", id, { ende: ende ? formatiereDatum(ende) : null, ...mietzeit, ...e.anlass });
  return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id } });
}

export async function loescheMietverhaeltnis(akteur: Akteur, id: string) {
  await verlangeZusatzrecht(akteur, { mietverhaeltnisId: id }, UNBEKANNT);
  return db.$transaction(async (tx) => {
    // Nie gesendete Entwürfe halten das Mietverhältnis nicht fest; scheitert das Löschen, bleiben auch sie.
    await tx.ausgehendeMail.deleteMany({ where: { mietverhaeltnisId: id, status: "ENTWURF" } });
    const mv = await tx.mietverhaeltnis.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            mails: true,
            abrechnungen: true,
            dokumente: true,
            emails: true,
            emailRegeln: true,
            kontakte: true,
            buchungen: true,
            aufgaben: true,
            schaeden: true,
            uebergabeprotokolle: true,
            mietvertragsentwuerfe: true,
            kautionsbewegungen: true,
            mahnschreiben: true,
            mieterhoehungen: true,
            vertragsunterschriften: true,
            kuendigungen: true,
            aufhebungsvertraege: true,
          },
        },
      },
    });
    if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
    const zugaenge = await tx.mieterZugang.count({ where: { gesperrtAm: null, mieter: { mietverhaeltnisId: id } } });
    pruefeLoeschbar("Das Mietverhältnis", [
      [zugaenge, "aktiver Mieter-Zugang", "aktive Mieter-Zugänge"],
      [mv._count.abrechnungen, "Abrechnung", "Abrechnungen"],
      [mv._count.dokumente, "Dokument", "Dokumente"],
      [mv._count.emails, "E-Mail", "E-Mails"],
      [mv._count.mails, "gesendete E-Mail", "gesendete E-Mails"],
      [mv._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [mv._count.kontakte, "Kontakt", "Kontakte"],
      [mv._count.buchungen, "Buchung", "Buchungen"],
      [mv._count.aufgaben, "Aufgabe", "Aufgaben"],
      [mv._count.schaeden, "Schaden", "Schäden"],
      [mv._count.uebergabeprotokolle, "Übergabeprotokoll", "Übergabeprotokolle"],
      [mv._count.mietvertragsentwuerfe, "Mietvertragsentwurf", "Mietvertragsentwürfe"],
      [mv._count.kautionsbewegungen, "Kautionsbewegung", "Kautionsbewegungen"],
      [mv._count.mahnschreiben, "Zahlungserinnerung bzw. Mahnung", "Zahlungserinnerungen bzw. Mahnungen"],
      [mv._count.mieterhoehungen, "Mieterhöhungsverlangen bzw. Indexerklärung", "Mieterhöhungsverlangen bzw. Indexerklärungen"],
      [mv._count.kuendigungen, "Kündigung", "Kündigungen"],
      [mv._count.aufhebungsvertraege, "Aufhebungsvertrag", "Aufhebungsverträge"],
      [mv._count.vertragsunterschriften, "unterschriebenes Dokument zum Mietvertrag", "unterschriebene Dokumente zum Mietvertrag"],
    ]);
    await tx.mietverhaeltnis.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Mietverhaeltnis", id, { wohnungId: mv.wohnungId });
    return { wohnungId: mv.wohnungId };
  });
}
