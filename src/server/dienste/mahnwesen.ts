// Mahnwesen am Mietkonto (Paket „kaution“): Zahlungserinnerung und Mahnung als PDF mit eigenem Mustertext
// (src/lib/mahnwesen/schreiben.ts), Verlauf am Mietkonto, „als versendet vermerken“. Regeln zu Beträgen, Fristen,
// „erledigt durch Zahlung“ und der Kündigungsschwelle in src/lib/mahnwesen/regeln.ts.
//
// Regeln:
// - Lesen (Verlauf, offene Beträge) ab VIEWER im Bereich, auch per Key (REST/MCP lesen den Verlauf). Erstellen nur ein
//   Mensch über die Web-Sitzung ab EDITOR; versendet vermerken ab EDITOR. Nichts wird von selbst erzeugt oder
//   verschickt; keine Gebühren, keine Zinsen.
// - Erstellen nur bei Rückstand nach der Schonfrist; eine Mahnung nur, wenn eine nicht erledigte Zahlungserinnerung
//   vorliegt, deren Frist abgelaufen ist (sonst nur mit ausdrücklicher Bestätigung), und mit einer Frist nach der Frist
//   der Erinnerung (Paket „schreiben“, src/lib/mahnwesen/reihenfolge.ts). Gespeichert werden Art, Datum, Frist, Rückstand und die offenen Forderungen (Schlüssel, Betrag,
//   Fälligkeit) – keine Titel, keine Namen. Das PDF liegt als Dokument am Mietverhältnis (Kategorie Korrespondenz,
//   nicht für Mieter freigegeben); AuditLog „exportieren“ am Mahnschreiben.

import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute, plusTage } from "@/lib/datum";
import { erledigtDurchZahlungAm, FRIST_VORGABE, kuendigungsSchwelle, lesePosten, MAHN_ART_TEXT, MAHN_ARTEN, mahnungMoeglich, offenePosten, VERSAND_WEGE } from "@/lib/mahnwesen/regeln";
import { erinnerungNachMahnungHinweis, bezugsErinnerung, MELDUNG_ERST_ERINNERUNG as ERST_ERINNERUNG, pruefeMahnung, standAm } from "@/lib/mahnwesen/reihenfolge";
import { baueMahnschreiben, MAHN_VORLAGE } from "@/lib/mahnwesen/schreiben";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeMietkonten, type Mietkonto } from "@/server/mietkonto/laden";
import { ladeMvImBestand, MELDUNG_KANDIDAT, MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { briefAlsPdf } from "@/server/pdf/brief";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";
import { datumOpt, datumPflicht, ganzzahlOpt, jaNeinOpt, optText } from "./schemata";

const UNBEKANNT = "Dieses Schreiben gibt es nicht.";
export const MELDUNG_NUR_WEB_MAHNUNG = "Zahlungserinnerungen und Mahnungen erzeugt ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";
export const MELDUNG_KEIN_RUECKSTAND = "Es gibt keinen Rückstand nach der Schonfrist; ein Schreiben ist nicht nötig.";
export const MELDUNG_ERST_ERINNERUNG = ERST_ERINNERUNG;

const AUSWAHL = { id: true, mietverhaeltnisId: true, art: true, datum: true, fristBis: true, rueckstandCent: true, posten: true, dokumentId: true, versendetAm: true, versandWeg: true, version: true, erstelltAm: true } as const;

type Roh = { id: string; art: "ERINNERUNG" | "MAHNUNG"; datum: Date; fristBis: Date; posten: unknown } & Record<string, unknown>;

/**
 * „Erledigt durch Zahlung am …“ je Schreiben (gerechnet aus dem Konto) und – Paket „schreiben“ – was von seinen
 * Forderungen heute noch offen ist (je Forderung höchstens der Betrag im Schreiben; null ohne Konto).
 */
function mitErledigt<T extends Roh>(liste: T[], konto: Mietkonto | null) {
  return liste.map((m) => {
    const posten = lesePosten(m.posten);
    const erledigtAm = konto ? erledigtDurchZahlungAm(konto.grundlage, konto.zahlungen, posten.map((p) => p.schluessel), { stichtag: konto.stichtag, schonfristTage: konto.schonfristTage }) : null;
    const nochOffenCent = konto
      ? posten.reduce((summe, p) => {
          const jetzt = konto.posten.find((x) => x.schluessel === p.schluessel);
          return summe + (jetzt && !jetzt.erledigt ? Math.min(jetzt.offenCent, p.offenCent) : 0);
        }, 0)
      : null;
    return { ...m, posten, erledigtAm, nochOffenCent };
  });
}

/** Verlauf der Schreiben eines Mietverhältnisses, neueste zuerst (mit Blatt für REST/MCP). */
export async function listeMahnschreiben(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const wo = { mietverhaeltnisId };
  await zaehleFuerBlatt(blatt, () => db.mahnschreiben.count({ where: wo }));
  const [liste, konten] = await Promise.all([
    db.mahnschreiben.findMany({ where: wo, select: AUSWAHL, orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }, { id: "asc" }], ...blattAbfrage(blatt) }),
    ladeMietkonten([mietverhaeltnisId]),
  ]);
  return mitErledigt(liste, konten.get(mietverhaeltnisId) ?? null);
}

export async function holeMahnschreiben(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const m = await db.mahnschreiben.findUnique({ where: { id }, select: AUSWAHL });
  if (!m) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: m.mietverhaeltnisId }, "lesen", UNBEKANNT);
  const konto = (await ladeMietkonten([m.mietverhaeltnisId])).get(m.mietverhaeltnisId) ?? null;
  return mitErledigt([m], konto)[0];
}

/** Stand für den Dialog am Mietkonto: offene Beträge, Verlauf, ob eine Mahnung möglich ist, Kündigungsschwelle. */
export async function holeMahnStand(akteur: Akteur, mietverhaeltnisId: string, stichtag?: Date) {
  const verlauf = await listeMahnschreiben(akteur, mietverhaeltnisId);
  // Offene Beträge zum Stichtag (Datum des Schreibens; Vorgabe heute): nur, was dann schon rückständig war.
  const konto = (await ladeMietkonten([mietverhaeltnisId], stichtag ? { stichtag } : {})).get(mietverhaeltnisId) ?? null;
  if (!konto) return { konto: null, verlauf, erinnerung: null, erinnerungHinweis: null, offen: [], mahnungMoeglich: false, schwelle: null };
  const stufe = stufeAm(konto.grundlage.stufen, konto.stichtag);
  const monatsmiete = stufe ? stufe.kaltmieteCent + (stufe.nebenkostenVorauszahlungCent ?? 0) : 0;
  const posten = konto.posten;
  // Paket „schreiben“: Bezugs-Erinnerung zum Stichtag, damit der Dialog vor einer laufenden Frist warnt.
  const erinnerung = bezugsErinnerung(verlauf, konto.stichtag);
  return {
    konto: { rueckstandCent: konto.rueckstandCent, kontoAb: konto.grundlage.kontoAb },
    verlauf,
    erinnerung: erinnerung ? { datum: erinnerung.datum, fristBis: erinnerung.fristBis, fristLaeuft: konto.stichtag.getTime() <= erinnerung.fristBis.getTime() } : null,
    erinnerungHinweis: erinnerungNachMahnungHinweis(verlauf),
    offen: offenePosten(posten).map((p) => ({ ...p, abrechnungsJahr: posten.find((x) => x.schluessel === p.schluessel)?.abrechnungsJahr ?? null })),
    mahnungMoeglich: mahnungMoeglich(verlauf, konto.rueckstandCent),
    schwelle: kuendigungsSchwelle(posten, monatsmiete),
  };
}

export const mahnschreibenSchema = z.object({
  art: z.enum(MAHN_ARTEN, { error: "Bitte Zahlungserinnerung oder Mahnung wählen." }),
  /** Datum des Schreibens (leer = heute) */
  datum: datumOpt(),
  /** Tage bis zur Zahlungsfrist (leer = Vorgabe 10 bzw. 7) */
  fristTage: ganzzahlOpt(1, 60, "Bitte eine Frist von 1 bis 60 Tagen angeben."),
  zusatz: optText(1000),
  /** Mahnung, obwohl die Frist der Zahlungserinnerung noch läuft (ausdrücklich bestätigt) */
  trotzFrist: jaNeinOpt(),
});

/** Erzeugt eine Zahlungserinnerung oder Mahnung (nur Web-Sitzung ab EDITOR). */
export async function erstelleMahnschreiben(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_MAHNUNG);
  const d = pruefe(mahnschreibenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  await ladeMvImBestand(db, mietverhaeltnisId);
  const datum = d.datum ?? heute();
  const stand = await holeMahnStand(akteur, mietverhaeltnisId, datum.getTime() < heute().getTime() ? datum : undefined);
  if (!stand.konto) throw new RegelFehler(MELDUNG_KANDIDAT);
  if (stand.offen.length === 0) throw new RegelFehler(MELDUNG_KEIN_RUECKSTAND);
  const tage = d.fristTage ?? FRIST_VORGABE[d.art];
  let fristBis = plusTage(datum, tage);
  let erinnerungVom: Date | null = null;
  if (d.art === "MAHNUNG") {
    const r = pruefeMahnung(stand.verlauf, datum, tage, d.trotzFrist === true);
    if (!r.ok) throw r.feld ? new EingabeFehler({ [r.feld]: r.meldung }, r.meldung) : new RegelFehler(r.meldung);
    fristBis = r.fristBis;
    erinnerungVom = r.erinnerung.datum;
  }
  const brief = await briefDaten(mietverhaeltnisId, datum);
  const schreiben = baueMahnschreiben({
    art: d.art,
    ...brief,
    datum,
    standAm: standAm(datum, heute()),
    fristBis,
    posten: stand.offen,
    erinnerungVom,
    kontoAb: stand.konto.kontoAb,
    zusatz: d.zusatz,
  });
  const unterschrift = await einsetzer?.lade(d.art === "MAHNUNG" ? "MAHNUNG" : "ZAHLUNGSERINNERUNG", brief.absenderIds);
  const pdf = await briefAlsPdf(schreiben, { thema: MAHN_ART_TEXT[d.art], unterschrift: unterschrift?.bild });
  const rueckstandCent = stand.offen.reduce((s, p) => s + p.offenCent, 0);
  return mitSchreibenAmMv(
    akteur,
    mietverhaeltnisId,
    pdf,
    {
      titel: `${MAHN_ART_TEXT[d.art]} vom ${formatiereDatum(datum)} – ${brief.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `${MAHN_ART_TEXT[d.art]}_${dateinameTeil(brief.mietsache.bezeichnung)}_${formatiereDatum(datum).replace(/\./g, "-")}.pdf`,
      datum,
      objektArt: "Mahnschreiben",
      vorlage: MAHN_VORLAGE.version,
      unterschrift,
    },
    async (tx, dokumentId) => {
      const m = await tx.mahnschreiben.create({
        data: {
          mietverhaeltnisId,
          art: d.art,
          datum,
          fristBis,
          rueckstandCent,
          posten: stand.offen.map((p) => ({ schluessel: p.schluessel, offenCent: p.offenCent, faelligAm: datumZuEingabe(p.faelligAm) })),
          dokumentId,
        },
        select: AUSWAHL,
      });
      await auditEintrag(tx, akteur, "anlegen", "Mahnschreiben", m.id, { mietverhaeltnisId, art: m.art, datum: datumZuEingabe(datum), fristBis: datumZuEingabe(fristBis), rueckstandCent });
      return { objektId: m.id, wert: { id: m.id, rueckstandCent, fristBis } };
    },
  );
}

export const versandSchema = z.object({
  versendetAm: datumPflicht("Bitte das Datum des Versands angeben."),
  versandWeg: z.enum(VERSAND_WEGE, { error: "Bitte den Weg wählen: Post, E-Mail oder persönlich." }),
});

/** „Als versendet vermerken“ mit Datum und Weg (ab EDITOR, mit baseVersion). Verschickt nichts. */
export async function vermerkeVersand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(versandSchema, eingabe);
  const alt = await db.mahnschreiben.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const { count } = await tx.mahnschreiben.updateMany({ where: { id, version }, data: { versendetAm: d.versendetAm, versandWeg: d.versandWeg, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.mahnschreiben.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "versendet", "Mahnschreiben", id, { mietverhaeltnisId: alt.mietverhaeltnisId, versendetAm: datumZuEingabe(d.versendetAm), versandWeg: d.versandWeg });
    return tx.mahnschreiben.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
  });
}
