// Schreiben zur Nebenkostenabrechnung als PDF (Paket „nebenkosten“): Anschreiben mit eigenem Mustertext, Aufstellung
// (./nebenkosten-aufstellung.ts) und auf Wunsch Seiten eines Dokuments als Anlage (Paket „schreiben2“). Nur ein Mensch über die Web-Sitzung ab EDITOR (wie beim Exposé). Das PDF wird als Dokument an der
// Abrechnung abgelegt (Kategorie ABRECHNUNG, Rolle ANSCHREIBEN, nicht für Mieter freigegeben – die Freigabe setzt
// ein Mensch); Datei, Dokument und AuditLog („exportieren“) in einer Transaktion.
//
// Zahlungsziel (Paket „schreiben2“): Es steht im Schreiben und wird im selben Schritt als Fälligkeit an der Abrechnung
// gespeichert; „versendet“ übernimmt es ins Mietkonto. An einer versendeten Abrechnung gilt die Fälligkeit des Mietkontos: Ein
// anderes Zahlungsziel wird abgelehnt, damit Schreiben und Konto nicht auseinanderlaufen.

import { bankFuerSchreiben } from "@/lib/schreiben/bankverbindung";
import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute, plusTage } from "@/lib/datum";
import { imSchreiben } from "@/lib/nebenkosten/ohne-kosten";
import { CO2_STUFEN } from "@/lib/nebenkosten/co2-stufe";
import { flaecheHundertstel } from "@/lib/nebenkosten/schluessel";
import { baueSchreiben, genannterZeitraum, SCHREIBEN_VORLAGE, zeitraumKurz } from "@/lib/nebenkosten/schreiben";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { empfaengerAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { mitAnlage } from "@/server/nebenkosten/anlage";
import { verlangeKostenOderBestaetigung } from "@/server/nebenkosten/ohne-kosten";
import { nebenkostenAlsPdf } from "@/server/nebenkosten/pdf";
import { ladeOrtsBank } from "@/server/schreiben/bank";
import { legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { pruefe } from "./gemeinsam";
import { aufstellungAus } from "./nebenkosten-aufstellung";
import { holeNebenkostenStand, type NebenkostenStand } from "./nebenkosten-stand";
import { datumOpt, dezimalOpt, euroOpt, ganzzahlOpt, jaNeinOpt, optText } from "./schemata";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";
export const MELDUNG_NUR_WEB_NK = "Das Schreiben zur Nebenkostenabrechnung erzeugt ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";

export const nebenkostenPdfSchema = z.object({
  /** Datum des Schreibens (leer = heute) */
  datum: datumOpt(),
  /** leer = Datum + 30 Tage */
  faelligAm: datumOpt(),
  /** Absatz zur neuen Vorauszahlung (§ 560 Abs. 4 BGB) aufnehmen */
  neueVorauszahlung: jaNeinOpt(),
  neueVorauszahlungAb: datumOpt(),
  neueVorauszahlungBetrag: euroOpt(),
  /** Dokument der Abrechnung oder ihrer Grundlage, dessen Seiten hinten angehängt werden (leer = keins) */
  anlageId: optText(50),
  /** „1–8“, leer = alle Seiten */
  anlageSeiten: optText(100),
  /** Fläche laut Messdienst in m², wenn sie von der Wohnfläche abweicht (nur Erläuterung) */
  messdienstFlaeche: dezimalOpt(2, 100_000),
  /** Bestätigung einer Abrechnung ohne Kosten (Paket „wegweiser“) */
  ohneKosten: jaNeinOpt(),
  ohneKostenStand: optText(2000),
  /** Stufe laut CO2KostAufG (nur Erläuterung) */
  co2Stufe: ganzzahlOpt(1, CO2_STUFEN, "Bitte eine Stufe von 1 bis 10 angeben."),
});

const MELDUNG_ANLAGE = "Dieses Dokument gehört nicht zu dieser Abrechnung oder ist kein PDF. Bitte neu wählen.";

/** Zahlungsziel des Schreibens (Regel im Dateikopf). */
function zahlungsziel(gewaehlt: Date | null, datum: Date, imKonto: Date | null): Date {
  if (imKonto) {
    if (gewaehlt && gewaehlt.getTime() !== imKonto.getTime()) {
      throw new EingabeFehler({
        faelligAm: `Die Abrechnung ist versendet; im Mietkonto ist das Ergebnis am ${formatiereDatum(imKonto)} fällig. Ein anderes Datum bitte zuerst an der Abrechnung unter „Versand und Fälligkeit ändern“ eintragen.`,
      });
    }
    return imKonto;
  }
  const ziel = gewaehlt ?? plusTage(datum, 30);
  if (ziel.getTime() < datum.getTime()) throw new EingabeFehler({ faelligAm: "Das Zahlungsziel darf nicht vor dem Datum des Schreibens liegen." });
  return ziel;
}

/** Name der Anlage im Schreiben. */
function anlagenName(d: { titel: string; abrechnungsRolle: string | null }, stand: NebenkostenStand): string {
  return d.abrechnungsRolle === "HEIZKOSTENABRECHNUNG" ? `Einzelabrechnung des Messdienstes ${stand.abrechnung.jahr}` : d.titel;
}

/** Erzeugt das PDF und legt es an der Abrechnung ab; liefert die Id des Dokuments. */
export async function erzeugeNebenkostenPdf(akteur: Akteur, abrechnungId: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_NK);
  const d = pruefe(nebenkostenPdfSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  const stand = await holeNebenkostenStand(akteur, abrechnungId);
  const a = stand.abrechnung;
  if (a.ergebnisCent === null || a.vorauszahlungenCent === null) {
    throw new RegelFehler("Für das Schreiben fehlen noch Kosten, Vorauszahlungen oder Ergebnis.");
  }
  verlangeKostenOderBestaetigung(akteur, [imSchreiben(a)], d);
  const datum = d.datum ?? heute();
  const faelligAm = zahlungsziel(d.faelligAm, datum, a.faelligImKonto);
  const anlage = d.anlageId ? (stand.anlagen.find((x) => x.id === d.anlageId) ?? null) : null;
  if (d.anlageId && !anlage) throw new EingabeFehler({ anlageId: MELDUNG_ANLAGE });
  if (!anlage && d.anlageSeiten) throw new EingabeFehler({ anlageId: "Bitte das Dokument wählen, dessen Seiten angehängt werden sollen." });
  const vermieter = (await vermieterDerEinheit(db, stand.wohnung.id)).vermieter;
  let neue: { ab: Date; betragCent: number; bisherCent: number | null } | null = null;
  if (d.neueVorauszahlung && stand.vorschlagEntfaellt) throw new RegelFehler(stand.vorschlagEntfaellt);
  if (d.neueVorauszahlung) {
    const stufe = stand.neueVorauszahlungStufe;
    const ab = stufe?.gueltigAb ?? d.neueVorauszahlungAb;
    const betrag = stufe?.nebenkostenVorauszahlungCent ?? d.neueVorauszahlungBetrag ?? stand.neueVorauszahlung?.monatCent ?? null;
    if (!ab || betrag === null) throw new RegelFehler("Für den Absatz zur neuen Vorauszahlung bitte Datum und Betrag angeben (oder die Vorauszahlung vorher übernehmen).");
    const stufen = await db.mietstufe.findMany({ where: { mietverhaeltnisId: stand.mietverhaeltnis!.id } });
    const vorher = stufeAm(stufen.filter((s) => s.id !== stufe?.id), new Date(ab.getTime() - 1));
    neue = { ab, betragCent: betrag, bisherCent: vorher?.nebenkostenVorauszahlungCent ?? null };
  }
  const mietsache = { art: stand.wohnung.art, bezeichnung: stand.wohnung.bezeichnung, ...stand.wohnung.anschrift };
  // Paket „schreiben“: nach Mietende an die Anschrift nach Auszug (zum Datum des Schreibens).
  const empfaenger = empfaengerAnschrift({ mietsache, ende: stand.mietverhaeltnis?.ende ?? null, neu: stand.mietverhaeltnis?.anschriftNachAuszug ?? null }, datum);
  const schreiben = baueSchreiben({
    empfaenger: empfaenger.anschrift,
    vermieter,
    bank: bankFuerSchreiben(await ladeOrtsBank(db, stand.wohnung.id), vermieter),
    mieter: stand.mietverhaeltnis?.briefMieter ?? [],
    mietsache,
    zeitraum: stand.kostenzeitraum,
    mietzeit: stand.mietzeit,
    kostenCent: a.umlagefaehigCent ?? 0,
    co2AbzugCent: a.co2AnteilVermieterCent ?? 0,
    vorauszahlungenCent: a.vorauszahlungenCent,
    vorauszahlungenText: a.vorauszahlungenText,
    ergebnisCent: a.ergebnisCent,
    datum,
    faelligAm,
    ersatzAufteilung: stand.posten.some((p) => p.umlagefaehig && p.aufteilungVermerk?.startsWith("ohne brauchbare Zwischenablesung")),
    neueVorauszahlung: neue,
    anlagen: anlage ? [anlagenName(anlage, stand)] : [],
  });
  const unterschrift = await einsetzer?.lade("NEBENKOSTENABRECHNUNG", vermieter);
  let pdf = await nebenkostenAlsPdf(schreiben, aufstellungAus(stand, { messdienstFlaeche: flaecheHundertstel(d.messdienstFlaeche), co2Stufe: d.co2Stufe }), { unterschrift: unterschrift?.bild });
  if (anlage) {
    const datei = await db.dokument.findUniqueOrThrow({ where: { id: anlage.id }, select: { sha256: true } });
    pdf = await mitAnlage(pdf, await leseAbgelegteDatei(datei.sha256), d.anlageSeiten);
  }
  const hash = sha256(pdf);
  const titel = `Betriebskostenabrechnung ${zeitraumKurz(genannterZeitraum(stand.kostenzeitraum, stand.mietzeit))} – ${(stand.mietverhaeltnis?.mieter ?? []).join(", ")}`.slice(0, 200);
  const neu = pruefeNeuesDokument({ titel, kategorie: "ABRECHNUNG", datum: datumZuEingabe(datum), abrechnungId, abrechnungsRolle: "ANSCHREIBEN" });
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      if (!istFesteAbrechnung({ art: "NEBENKOSTEN", status: a.status })) {
        // Mit Version: Änderte sich die Abrechnung seit dem Rechnen, passte das Schreiben nicht mehr zu ihr.
        const { count } = await tx.abrechnung.updateMany({ where: { id: abrechnungId, version: a.version }, data: { ergebnisFaelligAm: faelligAm, version: { increment: 1 } } });
        if (count === 0) throw new KonfliktFehler();
      }
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(
        tx,
        akteur,
        neu,
        { hash, dateiname: `Betriebskostenabrechnung_${stand.abrechnung.jahr}_${stand.wohnung.bezeichnung.replace(/[^\p{L}\p{N}]+/gu, "_")}.pdf`, mimeTyp: "application/pdf", groesse: pdf.length },
        { herkunft: `Nebenkostenabrechnung:${abrechnungId}` },
      );
      await auditEintrag(tx, akteur, "exportieren", "Abrechnung", abrechnungId, { dokumentId: dok.id, vorlage: SCHREIBEN_VORLAGE.version, groesse: pdf.length, faelligAm: datumZuEingabe(faelligAm), ...(anlage ? { anlageId: anlage.id } : {}), ...unterschrift?.vermerk });
      await unterschrift?.halteFest(tx, { dokumentId: dok.id });
      return { dokumentId: dok.id, groesse: pdf.length };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
