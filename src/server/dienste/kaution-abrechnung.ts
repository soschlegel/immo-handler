// Abrechnung der Kaution beim Auszug (Paket „kaution“): Vorschläge für Einbehalte und der geführte Abschluss mit
// Schreiben „Abrechnung der Mietkaution“ (Mustertext src/lib/kaution/schreiben.ts).
//
// Regeln:
// - Nur an einem Mietverhältnis mit Ende (beendet oder endend) im Bestand. Vorschläge lesen ab VIEWER; abrechnen nur
//   ein Mensch über die Web-Sitzung ab EDITOR (wie jedes Schreiben); Bewegungen allein erfassen auch Keys
//   (./kaution.ts).
// - Vorschläge (nichts wird gespeichert): offene Miete (fällige Monate und Übertrag laut Mietkonto) und offene
//   Nachzahlungen versendeter Nebenkostenabrechnungen mit Betrag; Mängel aus dem Auszugsprotokoll nur als Erinnerung
//   ohne Betrag (die App rät keinen Betrag); „Einbehalt für die noch ausstehende Nebenkostenabrechnung“ mit freiem Betrag
//   (Hinweis „angemessen, bitte prüfen“).
// - Abschluss in einer Transaktion unter der Sperre auf das Mietverhältnis: Zinsgutschrift und Einbehalte als Bewegungen
//   (mit den gewählten Buchungen, Regel in ./kaution.ts), Schreiben als Dokument am Mietverhältnis (Kategorie
//   Korrespondenz, nicht für Mieter), Tag der Abrechnung an der Kaution, auf Wunsch die Rückzahlung des Rests als
//   Bewegung; AuditLog „exportieren“. Einbehalte zusammen höchstens bis zum Guthaben samt Zinsen.
// - Das Schreiben zeigt die Bewegungen vor der Rückzahlung dieses Schritts und nennt die Rückzahlung als Ergebnis. Die
//   Bankverbindung des Mieters ist Freitext nur für das Schreiben; sie wird nicht gespeichert und steht nicht im AuditLog.
// - Wurde inzwischen eine Bewegung erfasst (anderer Stand als beim Rechnen des Schreibens), bricht der Abschluss mit
//   „Wurde inzwischen geändert“ ab.

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { EINBEHALT_GRUENDE, kautionsStand, type Bewegung } from "@/lib/kaution/regeln";
import { baueKautionsSchreiben, KAUTION_VORLAGE } from "@/lib/kaution/schreiben";
import { MELDUNG_VOR_AUSZUG, vorDemAuszug } from "@/lib/kaution/zeitpunkt";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { db } from "@/server/db";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { ladeMvImBestand } from "@/server/mietkonto/mv";
import { briefAlsPdf } from "@/server/pdf/brief";
import { pruefe } from "./gemeinsam";
import { BUCHUNG_ZUM_GRUND, erledigeKautionsAufgabeInTx, ladeKautionsDaten, legeBewegungAnInTx, MELDUNG_UEBER_GUTHABEN, MV_UNBEKANNT, rechneKaution, type BewegungDaten } from "./kaution";
import { leseRaeume } from "./uebergabe-schemata";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";
import { datumOpt, euroOpt, jaNeinOpt, optText } from "./schemata";
import { ladeSchonfrist } from "@/server/mietkonto/laden";

export const MELDUNG_NUR_WEB_KAUTION = "Die Abrechnung der Kaution erzeugt ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";
export const MELDUNG_OHNE_ENDE = "Die Kaution wird beim Auszug abgerechnet. Bitte zuerst das Ende des Mietverhältnisses eintragen.";

/** Vorschläge für die Abrechnung (ändert nichts). */
export async function vorschlaegeKautionsabrechnung(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const [daten, schonfristTage] = await Promise.all([ladeKautionsDaten(db, mietverhaeltnisId), ladeSchonfrist()]);
  const stichtag = heute();
  const konto = (await ladeMietkonten([mietverhaeltnisId], { stichtag })).get(mietverhaeltnisId) ?? null;
  const offen = (konto?.posten ?? []).filter((p) => p.faellig && p.offenCent > 0 && !p.erledigt);
  const miete = offen.filter((p) => p.art !== "ABRECHNUNG");
  const mangel = daten.auszug ? leseRaeume(daten.auszug.raeume).filter((r) => r.zustand === "MANGEL") : [];
  return {
    ...rechneKaution(daten, { stichtag, schonfristTage }),
    ende: daten.mv.ende,
    mieteCent: miete.reduce((s, p) => s + p.offenCent, 0),
    mieteMonate: miete.map((p) => p.schluessel),
    nachzahlungen: offen.filter((p) => p.art === "ABRECHNUNG").map((p) => ({ abrechnungId: p.abrechnungId!, jahr: p.abrechnungsJahr ?? null, offenCent: p.offenCent })),
    maengel: mangel.map((r) => ({ raum: r.name, beschreibung: r.beschreibung })),
    auszugAbgeschlossen: daten.auszug?.status === "ABGESCHLOSSEN",
  };
}

const einbehaltSchema = z.object({
  grund: z.enum(EINBEHALT_GRUENDE, { error: "Bitte den Grund des Einbehalts wählen." }),
  betrag: euroOpt(),
  text: optText(500),
  buchungAnlegen: jaNeinOpt(),
});

export const kautionsabrechnungSchema = z.object({
  /** Datum des Schreibens (leer = heute) */
  datum: datumOpt(),
  zinsen: euroOpt(),
  zinsenDatum: datumOpt(),
  einbehalte: z.array(einbehaltSchema).max(20, "Höchstens 20 Einbehalte.").default([]),
  /** Bankverbindung des Mieters (nur für das Schreiben) */
  mieterKonto: optText(200),
  rueckzahlungAm: datumOpt(),
  rueckzahlungErfassen: jaNeinOpt(),
  /** Paket „schreiben“: vor der Rückgabe bzw. dem Mietende abrechnen (ausdrücklich bestätigt) */
  vorAuszug: jaNeinOpt(),
});

/**
 * Rechnet die Kaution ab (nur Web-Sitzung ab EDITOR): Bewegungen, Buchungen, Schreiben und Status in einem Schritt.
 * Liefert die Id des Dokuments und den Auszahlungsbetrag.
 */
export async function rechneKautionAb(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_KAUTION);
  const d = pruefe(kautionsabrechnungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  await ladeMvImBestand(db, mietverhaeltnisId);
  const daten = await ladeKautionsDaten(db, mietverhaeltnisId);
  if (!daten.mv.ende) throw new RegelFehler(MELDUNG_OHNE_ENDE);
  const datum = d.datum ?? heute();
  // Paket „schreiben“: vor dem Auszug nur mit Bestätigung (Regeln in src/lib/kaution/zeitpunkt.ts).
  const rueckgabe = daten.auszug?.status === "ABGESCHLOSSEN" ? daten.auszug.datum : null;
  if (vorDemAuszug({ datum, ende: daten.mv.ende, rueckgabe }) && d.vorAuszug !== true) throw new EingabeFehler({ vorAuszug: MELDUNG_VOR_AUSZUG }, MELDUNG_VOR_AUSZUG);

  const fehler: Record<string, string> = {};
  d.einbehalte.forEach((e, i) => {
    if (!e.betrag || e.betrag <= 0) fehler[`einbehalte.${i}.betrag`] = "Bitte den Betrag angeben (größer als 0).";
    if (e.buchungAnlegen && !BUCHUNG_ZUM_GRUND[e.grund]) fehler[`einbehalte.${i}.buchungAnlegen`] = "Zu diesem Grund entsteht keine Buchung.";
  });
  if (d.zinsen !== null && d.zinsen < 0) fehler.zinsen = "Zinsen können nicht negativ sein.";
  if (Object.keys(fehler).length) throw new EingabeFehler(fehler);

  const neu: BewegungDaten[] = [];
  if (d.zinsen) neu.push({ datum: d.zinsenDatum ?? datum, art: "ZINSEN", betrag: d.zinsen, grund: null, text: null, buchungAnlegen: false });
  for (const e of d.einbehalte) neu.push({ datum, art: "EINBEHALT", betrag: e.betrag!, grund: e.grund, text: e.text, buchungAnlegen: e.buchungAnlegen ?? false });
  const vorher: (Bewegung & { text: string | null })[] = daten.bewegungen.map((b) => ({ datum: b.datum, art: b.art, betragCent: b.betragCent, grund: b.grund, text: b.text }));
  const alle = [...vorher, ...neu.map((b) => ({ datum: b.datum, art: b.art, betragCent: b.betrag, grund: b.grund, text: b.text }))];
  const stand = kautionsStand(daten.mv.kautionCent, alle);
  if (stand.guthabenCent < 0) throw new EingabeFehler({ einbehalte: MELDUNG_UEBER_GUTHABEN });

  const brief = await briefDaten(mietverhaeltnisId, datum);
  const schreiben = baueKautionsSchreiben({
    ...brief,
    vermieterBank: brief.bank,
    datum,
    ende: daten.mv.ende,
    rueckgabe,
    vereinbartCent: daten.mv.kautionCent,
    anlage: daten.mv.kaution?.anlage ?? null,
    bank: daten.mv.kaution?.bank ?? null,
    bewegungen: alle,
    mieterKonto: d.mieterKonto,
    rueckzahlungAm: stand.guthabenCent > 0 ? d.rueckzahlungAm : null,
  });
  const unterschrift = await einsetzer?.lade("KAUTIONSABRECHNUNG", brief.absenderIds);
  const pdf = await briefAlsPdf(schreiben, { thema: "Abrechnung der Mietkaution", unterschrift: unterschrift?.bild });
  const erfassen = d.rueckzahlungErfassen && stand.guthabenCent > 0;
  const vorherSchluessel = daten.bewegungen.map((b) => `${b.id}:${b.version}`).join(",");

  return mitSchreibenAmMv(
    akteur,
    mietverhaeltnisId,
    pdf,
    {
      titel: `Abrechnung der Mietkaution – ${brief.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `Kautionsabrechnung_${dateinameTeil(brief.mietsache.bezeichnung)}_${formatiereDatum(datum).replace(/\./g, "-")}.pdf`,
      datum,
      objektArt: "Kaution",
      vorlage: KAUTION_VORLAGE.version,
      unterschrift,
    },
    async (tx, dokumentId) => {
      const mv = await ladeMvImBestand(tx, mietverhaeltnisId);
      await tx.$queryRaw`SELECT id FROM "Mietverhaeltnis" WHERE id = ${mietverhaeltnisId} FOR UPDATE`;
      const jetzt = await tx.kautionsbewegung.findMany({ where: { mietverhaeltnisId }, select: { id: true, version: true }, orderBy: [{ datum: "asc" }, { erstelltAm: "asc" }, { id: "asc" }] });
      if (jetzt.map((b) => `${b.id}:${b.version}`).join(",") !== vorherSchluessel) throw new KonfliktFehler();
      for (const b of neu) await legeBewegungAnInTx(tx, akteur, mv, b, "kautionsabrechnung");
      let rueckzahlungId: string | null = null;
      if (erfassen) {
        const r = await legeBewegungAnInTx(
          tx,
          akteur,
          mv,
          { datum: d.rueckzahlungAm ?? datum, art: "RUECKZAHLUNG", betrag: stand.guthabenCent, grund: null, text: "Auszahlung laut Kautionsabrechnung", buchungAnlegen: false },
          "kautionsabrechnung",
        );
        rueckzahlungId = r.id;
      }
      const k = await tx.kaution.upsert({
        where: { mietverhaeltnisId },
        create: { mietverhaeltnisId, abgerechnetAm: datum, abrechnungDokumentId: dokumentId },
        update: { abgerechnetAm: datum, abrechnungDokumentId: dokumentId, version: { increment: 1 } },
      });
      await erledigeKautionsAufgabeInTx(tx, akteur, mietverhaeltnisId);
      return { objektId: k.id, wert: { auszahlungCent: stand.guthabenCent, rueckzahlungId, neueBewegungen: neu.length } };
    },
  );
}
