// Schreiben zur Nebenkostenabrechnung als PDF (Paket „nebenkosten“): Anschreiben mit eigenem Mustertext und
// Aufstellung. Nur ein Mensch über die Web-Sitzung ab EDITOR (wie beim Exposé). Das PDF wird als Dokument an der
// Abrechnung abgelegt (Kategorie ABRECHNUNG, Rolle ANSCHREIBEN, nicht für Mieter freigegeben – die Freigabe setzt
// ein Mensch); Datei, Dokument und AuditLog („exportieren“) in einer Transaktion.

import { bankFuerSchreiben } from "@/lib/schreiben/bankverbindung";
import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute, plusTage } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { Aufteilung } from "@/lib/nebenkosten/kostenarten";
import { VORAUSZAHLUNG_GRUNDLAGE_TEXT, type VorauszahlungGrundlage } from "@/lib/nebenkosten/ergebnis";
import { schluesselErlaeuterung, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { mietsacheWort } from "@/lib/nutzung";
import { baueSchreiben, SCHREIBEN_VORLAGE } from "@/lib/nebenkosten/schreiben";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { empfaengerAnschrift } from "@/lib/schreiben/empfaenger";
import { RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { nebenkostenAlsPdf, type AufstellungsDaten } from "@/server/nebenkosten/pdf";
import { legeDateiAb, sha256 } from "@/server/speicher";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { pruefe } from "./gemeinsam";
import { holeNebenkostenStand, type NebenkostenStand } from "./nebenkosten-stand";
import { datumOpt, euroOpt, jaNeinOpt } from "./schemata";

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
});

const STEUER_TEXT = { HAUSHALTSNAHE_DIENSTLEISTUNG: "haushaltsnahe Dienstleistung", HANDWERKERLEISTUNG: "Handwerkerleistung" } as const;

const AUFTEILUNG_ERKLAERUNG: Record<Aufteilung, string> = {
  TAGE: "Nach Tagen: Bei einem Wechsel der Nutzer im Abrechnungszeitraum zählt der Anteil der Tage Ihrer Mietzeit.",
  GRADTAGE:
    "Nach Gradtagen: Heizkosten ohne Zwischenablesung werden nach dem üblichen Wärmebedarf der Monate geteilt (Januar 170, Februar 150, März 130, April 80, Mai 40, Juni bis August zusammen 40, September 30, Oktober 80, November 120, Dezember 160 Promille).",
  ZAEHLER: "Nach Zählerständen: Grundlage sind die abgelesenen Stände zu Beginn und Ende Ihrer Mietzeit.",
  GANZ: "Ganz: Der Betrag betrifft nur Ihre Mietzeit.",
};

/** Aufstellung aus dem Stand (reine Umformung). */
export function aufstellungAus(stand: NebenkostenStand): AufstellungsDaten {
  const a = stand.abrechnung;
  const posten = stand.posten.filter((p) => p.umlagefaehig && p.zeile);
  const zeitraum = `${formatiereDatum(stand.kostenzeitraum.von)} – ${formatiereDatum(stand.kostenzeitraum.bis)}`;
  const angaben: [string, string][] = [
    ["Mietsache", `${stand.wohnung.bezeichnung}, ${stand.wohnung.wohnobjekt.strasse}, ${stand.wohnung.wohnobjekt.plz} ${stand.wohnung.wohnobjekt.ort}`],
    ["Mieter", stand.mietverhaeltnis?.mieter.join(", ") ?? ""],
    ["Abrechnungszeitraum", zeitraum],
  ];
  if (stand.mietzeit) angaben.push(["Ihre Mietzeit darin", `${formatiereDatum(stand.mietzeit.von)} – ${formatiereDatum(stand.mietzeit.bis)} (${stand.mietzeitTage} Tage)`]);
  if (stand.wohnung.wohnflaecheQm) angaben.push(["Wohnfläche", `${stand.wohnung.wohnflaecheQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`]);
  if (stand.personen && posten.some((p) => p.umlageschluessel === "PERSONEN")) angaben.push(["Personen", String(stand.personen)]);
  const co2 = a.co2AnteilVermieterCent ?? 0;
  const summen: [string, string][] = [["Summe Ihrer Betriebskosten", euroText(a.umlagefaehigCent ?? 0)]];
  if (co2) summen.push(["abzüglich Anteil des Vermieters an den CO2-Kosten", `− ${euroText(co2)}`]);
  const grundlage = a.vorauszahlungGrundlage ? ` (${VORAUSZAHLUNG_GRUNDLAGE_TEXT[a.vorauszahlungGrundlage as VorauszahlungGrundlage]})` : "";
  summen.push([`abzüglich Ihrer Vorauszahlungen${grundlage}`, `− ${euroText(a.vorauszahlungenCent ?? 0)}`]);
  const e = a.ergebnisCent ?? 0;
  const ergebnis: [string, string] = e > 0 ? ["Nachzahlung", euroText(e)] : e < 0 ? ["Guthaben", euroText(-e)] : ["Ergebnis", euroText(0)];
  const schluessel = [...new Set(posten.map((p) => p.umlageschluessel).filter((x): x is Umlageschluessel => !!x))];
  const aufteilungen = [...new Set(posten.filter((p) => p.zeile?.zeit && p.zeile.zeit !== "ganzer Zeitraum").map((p) => p.aufteilung).filter((x): x is Aufteilung => !!x))];
  const erlaeuterungen = [
    ...schluessel.map((x) => schluesselErlaeuterung(x, stand.wohnung.art)),
    ...aufteilungen.map((x) => AUFTEILUNG_ERKLAERUNG[x]),
    "Rundung: Die Beträge sind auf ganze Cent gerundet; Restcent werden so verteilt, dass die Teile zusammen genau die Gesamtkosten ergeben.",
  ];
  const vermerke = [...new Set(posten.filter((p) => p.aufteilungVermerk).map((p) => `${p.bezeichnung}: ${p.aufteilungVermerk}`))];
  const co2Zeilen =
    a.co2KostenCent !== null && a.co2KostenCent !== undefined
      ? [
          `CO2-Kosten ${mietsacheWort(stand.wohnung.art, "ihr")} laut Heizkostenabrechnung${a.messdienst ? ` (${a.messdienst})` : ""}: ${euroText(a.co2KostenCent)}.`,
          co2
            ? `Davon trägt der Vermieter ${a.co2AnteilVermieterProzent ? `${String(a.co2AnteilVermieterProzent).replace(".", ",")} % = ` : ""}${euroText(co2)}; dieser Betrag ist oben von Ihren Kosten abgezogen.`
            : "Ein Anteil des Vermieters ist nicht abgezogen.",
        ]
      : null;
  const anlage35a: [string, string, string][] = posten
    .filter((p) => p.steuerermaessigung)
    .map((p) => [p.bezeichnung, STEUER_TEXT[p.steuerermaessigung!], p.lohnanteilCent !== null ? euroText(p.lohnanteilCent) : "nicht ausgewiesen"]);
  return {
    titel: `Aufstellung der Betriebskosten ${zeitraum}`,
    angaben,
    zeilen: posten.map((p) => p.zeile!),
    summen,
    ergebnis,
    erlaeuterungen,
    vermerke,
    co2: co2Zeilen,
    anlage35a,
  };
}

/** Erzeugt das PDF und legt es an der Abrechnung ab; liefert die Id des Dokuments. */
export async function erzeugeNebenkostenPdf(akteur: Akteur, abrechnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_NK);
  const d = pruefe(nebenkostenPdfSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  const stand = await holeNebenkostenStand(akteur, abrechnungId);
  const a = stand.abrechnung;
  if (a.ergebnisCent === null || a.vorauszahlungenCent === null) {
    throw new RegelFehler("Für das Schreiben fehlen noch Kosten, Vorauszahlungen oder Ergebnis.");
  }
  const datum = d.datum ?? heute();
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
  const mietsache = { art: stand.wohnung.art, bezeichnung: stand.wohnung.bezeichnung, strasse: stand.wohnung.wohnobjekt.strasse, plz: stand.wohnung.wohnobjekt.plz, ort: stand.wohnung.wohnobjekt.ort };
  // Paket „schreiben“: nach Mietende an die Anschrift nach Auszug (zum Datum des Schreibens).
  const empfaenger = empfaengerAnschrift({ mietsache, ende: stand.mietverhaeltnis?.ende ?? null, neu: stand.mietverhaeltnis?.anschriftNachAuszug ?? null }, datum);
  const schreiben = baueSchreiben({
    empfaenger: empfaenger.anschrift,
    vermieter,
    bank: bankFuerSchreiben(vermieter),
    mieter: stand.mietverhaeltnis?.mieter ?? [],
    mietsache,
    zeitraum: stand.kostenzeitraum,
    mietzeit: stand.mietzeit,
    kostenCent: (a.umlagefaehigCent ?? 0) - (a.co2AnteilVermieterCent ?? 0),
    co2AbzugCent: a.co2AnteilVermieterCent ?? 0,
    vorauszahlungenCent: a.vorauszahlungenCent,
    ergebnisCent: a.ergebnisCent,
    datum,
    faelligAm: d.faelligAm ?? plusTage(datum, 30),
    ersatzAufteilung: stand.posten.some((p) => p.umlagefaehig && p.aufteilungVermerk?.startsWith("ohne brauchbare Zwischenablesung")),
    neueVorauszahlung: neue,
  });
  const pdf = await nebenkostenAlsPdf(schreiben, aufstellungAus(stand));
  const hash = sha256(pdf);
  const titel = `Betriebskostenabrechnung ${stand.abrechnung.jahr} – ${(stand.mietverhaeltnis?.mieter ?? []).join(", ")}`.slice(0, 200);
  const neu = pruefeNeuesDokument({ titel, kategorie: "ABRECHNUNG", datum: datumZuEingabe(datum), abrechnungId, abrechnungsRolle: "ANSCHREIBEN" });
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(
        tx,
        akteur,
        neu,
        { hash, dateiname: `Betriebskostenabrechnung_${stand.abrechnung.jahr}_${stand.wohnung.bezeichnung.replace(/[^\p{L}\p{N}]+/gu, "_")}.pdf`, mimeTyp: "application/pdf", groesse: pdf.length },
        { herkunft: `Nebenkostenabrechnung:${abrechnungId}` },
      );
      await auditEintrag(tx, akteur, "exportieren", "Abrechnung", abrechnungId, { dokumentId: dok.id, vorlage: SCHREIBEN_VORLAGE.version, groesse: pdf.length });
      return { dokumentId: dok.id, groesse: pdf.length };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
