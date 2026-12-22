// Finanzierungsübersicht für die Bank (Paket „kauf3“): aus einem Szenario erzeugt, als Dokument (Kategorie SONSTIGES)
// am Wohnobjekt abgelegt und heruntergeladen. Nur ein Mensch ab EDITOR über die Web-Sitzung (wie das Exposé), mit
// Änderungsrecht am Objekt. Optional Bestandsübersicht („Mit diesem Kauf“) und Steuerwirkung – beides nur, wenn
// angekreuzt; ohne Ankreuzen stehen weder Grenzsteuersatz noch Steuerwirkung im PDF. Bilder nur über `bildFuerPdf`.

import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { rechneBestandWirkung } from "@/lib/kaufrechner";
import { formatiereCent, formatiereFaktor, formatiereProzent } from "@/lib/kaufrechner/format";
import type { Ergebnis } from "@/lib/kaufrechner/typen";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { bankPdf, type BankPdfDaten } from "@/server/bank/pdf";
import { db } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import { bildFuerPdf, MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { dateiVorhanden, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { holeBestandSummen } from "./bestand-wirkung";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { pruefe } from "./gemeinsam";
import { holeSzenario } from "./szenarien";

export const MELDUNG_NUR_WEB_BANK = "Die Finanzierungsübersicht erzeugt ein Mensch in der Web-Oberfläche.";

const optionenSchema = z.object({
  bestand: z.boolean().default(false),
  steuer: z.boolean().default(false),
  eigentuemerId: z.string().max(50).nullish(),
});

const ART_TEXT = { WOHNUNG: "Wohnung", HAUS: "Haus", STELLPLATZ: "Stellplatz/Garage" } as const;
const BILD = ["image/jpeg", "image/png", "image/webp"];

async function bild(id: string | undefined, mimeTyp: string, sha: string, kante: number) {
  if (!id || !(await dateiVorhanden(sha))) return { daten: null, hinweis: null };
  const b = await bildFuerPdf(await leseAbgelegteDatei(sha), mimeTyp, { kante, pngBehalten: true });
  return { daten: b.daten ?? null, hinweis: b.zuGross ? MELDUNG_BILD_ZU_GROSS : null };
}

/** Foto (Titelbild des Exposés der ersten Einheit, sonst erstes Foto) und neuester Grundriss als Bild. */
async function bilder(wohnobjektId: string) {
  const doks = await db.dokument.findMany({
    where: { kategorie: { in: ["FOTO", "GRUNDRISS"] }, mimeTyp: { in: BILD }, OR: [{ wohnobjektId }, { wohnung: { wohnobjektId } }] },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
    select: { id: true, kategorie: true, mimeTyp: true, sha256: true, wohnungId: true },
  });
  const titelId = (await db.expose.findFirst({ where: { wohnung: { wohnobjektId } }, orderBy: { erstelltAm: "asc" }, select: { titelbildId: true } }))?.titelbildId;
  const fotos = doks.filter((d) => d.kategorie === "FOTO");
  const foto = fotos.find((f) => f.id === titelId) ?? fotos.find((f) => f.wohnungId) ?? fotos[0];
  const grundriss = doks.filter((d) => d.kategorie === "GRUNDRISS").at(-1);
  return {
    foto: foto ? await bild(foto.id, foto.mimeTyp, foto.sha256, 1600) : { daten: null, hinweis: null },
    grundriss: grundriss ? await bild(grundriss.id, grundriss.mimeTyp, grundriss.sha256, 2400) : { daten: null, hinweis: null },
  };
}

function tilgungZeilen(e: Ergebnis): string[][] {
  const jahre = e.finanzierung.jahre;
  const wahl = jahre.filter((j, i) => j.jahr <= 10 || j.jahr % 5 === 0 || i === jahre.length - 1);
  return wahl.map((j) => [`${j.jahr} (${j.kalenderjahr})`, formatiereCent(j.zinsenCent), formatiereCent(j.tilgungCent + j.sondertilgungCent), formatiereCent(j.restschuldCent)]);
}

/** Erzeugt das PDF eines Szenarios, legt es als Dokument am Objekt ab und liefert die Id zum Herunterladen. */
export async function erzeugeFinanzierungsuebersicht(akteur: Akteur, szenarioId: string, eingabe: unknown = {}) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_BANK);
  const o = pruefe(optionenSchema, eingabe ?? {});
  const s = await holeSzenario(akteur, szenarioId);
  const wohnobjektId = s.szenario.wohnobjektId;
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", "Dieses Szenario gibt es nicht.");
  const objekt = await db.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: { name: true, strasse: true, plz: true, ort: true, baujahr: true, wohnungen: { select: { art: true, wohnflaecheQm: true, zimmer: true } } },
  });
  if (!objekt) throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
  const e = s.ergebnis;
  const ein = s.szenario.eingaben;
  const k = e.kosten;
  const stichtag = heute();
  const flaeche = s.rahmen.wohnflaecheHundertstelQm;
  const bestand = o.bestand ? rechneBestandWirkung(await holeBestandSummen(akteur, o.eigentuemerId ?? null), ein, s.szenario.nutzung, e) : null;
  // Bildumwandlung und PDF sind teuer: über die Plätze für Exporte (429, wenn schon zwei laufen); der Platz wird in
  // jedem Fall freigegeben, auch wenn zwischen Bildern und PDF etwas scheitert.
  const pdf = await plaetze.export.mit(async () => {
    const b = await bilder(wohnobjektId);
    const aufstellung = ein.sanierung.aufstellung.filter((z) => z.ziel === "investition");
    const ohneAufstellung = k.investitionCent - aufstellung.reduce((a, z) => a + z.betragCent, 0);
    const vermietet = e.vermietung;

    const daten: BankPdfDaten = {
      titel: objekt.name,
      unterzeile: `${objekt.strasse}, ${objekt.plz} ${objekt.ort}`,
      stand: formatiereDatum(stichtag),
      foto: b.foto.daten,
      fotoHinweis: b.foto.hinweis ? `Foto: ${b.foto.hinweis}.` : null,
      grundriss: b.grundriss.daten,
      grundrissHinweis: b.grundriss.hinweis ? `Grundriss: ${b.grundriss.hinweis}.` : null,
      objekt: [
        ["Anschrift", `${objekt.strasse}, ${objekt.plz} ${objekt.ort}`],
        ["Art", [...new Set(objekt.wohnungen.map((w) => ART_TEXT[w.art]))].join(", ") || "–"],
        ["Wohnfläche", flaeche ? `${(flaeche / 100).toLocaleString("de-DE")} m²` : "–"],
        ["Baujahr", objekt.baujahr ? String(objekt.baujahr) : "–"],
        ["Szenario", `${s.szenario.name} (${s.szenario.nutzung === "VERMIETUNG" ? "Vermietung" : "Eigennutzung"})`],
      ],
      kosten: [
        ["Kaufpreis", formatiereCent(k.kaufpreisCent)],
        [`Grunderwerbsteuer (${formatiereProzent(k.nebenkosten.grunderwerbsteuerBp)})`, formatiereCent(k.nebenkosten.grunderwerbsteuerCent)],
        ["Notar und Grundbuch", formatiereCent(k.nebenkosten.notarGrundbuchCent)],
        ...(k.nebenkosten.maklerCent > 0 ? [["Makler", formatiereCent(k.nebenkosten.maklerCent)] as [string, string]] : []),
        ...(k.nebenkosten.sonstigeCent > 0 ? [["Sonstige Kosten", formatiereCent(k.nebenkosten.sonstigeCent)] as [string, string]] : []),
        ["Nebenkosten gesamt", formatiereCent(k.nebenkosten.summeCent)],
      ],
      investition:
        k.investitionCent > 0
          ? {
              zeilen: [
                ...aufstellung.map((z) => [z.bezeichnung, formatiereCent(z.betragCent)] as [string, string]),
                ...(ohneAufstellung > 0 ? [["Weitere Investition", formatiereCent(ohneAufstellung)] as [string, string]] : []),
              ],
              summe: formatiereCent(k.investitionCent),
            }
          : null,
      finanzierung: [
        ["Gesamtkosten (Kaufpreis + Nebenkosten + Investition)", formatiereCent(k.gesamtCent)],
        ["Eigenkapital", formatiereCent(k.eigenkapitalCent)],
        ["Eigenkapitalquote", formatiereProzent(k.eigenkapitalquoteBp)],
        ["Darlehen gesamt", formatiereCent(k.darlehenSummeCent)],
        ...(k.differenzCent !== 0 ? [[k.differenzCent < 0 ? "Finanzierungslücke" : "Überdeckung", formatiereCent(Math.abs(k.differenzCent))] as [string, string]] : []),
      ],
      darlehen: ein.finanzierung.darlehen.map((d, i) => {
        const r = e.finanzierung.darlehen[i];
        return [
          d.name,
          formatiereCent(d.betragCent),
          formatiereProzent(d.sollzinsBp),
          d.tilgungsart === "rate" ? `Rate ${formatiereCent(d.rateCent)}` : `${formatiereProzent(d.anfTilgungBp)} anf. Tilgung`,
          `${d.zinsbindungJahre} Jahre`,
          formatiereCent(r?.rateCent ?? null),
        ];
      }),
      nutzung: vermietet
        ? {
            titel: "Mieteinnahmen",
            zeilen: [
              ["Kaltmiete im Monat", formatiereCent(ein.vermietung.kaltmieteMonatCent)],
              ["Jahreskaltmiete", formatiereCent(vermietet.jahresmieteSollCent)],
              ["Nicht umlagefähige Kosten im Monat", formatiereCent(ein.vermietung.nichtUmlagefaehigMonatCent)],
              ["Instandhaltungsrücklage im Jahr", formatiereCent(vermietet.ruecklageJahrCent)],
            ],
          }
        : {
            titel: "Eigennutzung",
            zeilen: [
              ["Bisherige Kaltmiete im Monat", formatiereCent(ein.eigennutzung.ersparteMieteMonatCent)],
              ["Laufende Kosten im Monat", formatiereCent(ein.eigennutzung.kostenMonatCent)],
            ],
          },
      kennzahlen: vermietet
        ? [
            ["Kaufpreisfaktor", formatiereFaktor(vermietet.kaufpreisfaktorHundertstel)],
            ["Bruttomietrendite", formatiereProzent(vermietet.bruttoRenditeBp)],
            ["Nettomietrendite", formatiereProzent(vermietet.nettoRenditeBp)],
            ["Monatsrate gesamt", formatiereCent(e.finanzierung.rateGesamtCent)],
            ["Überschuss vor Steuern im Monat", formatiereCent(vermietet.ueberschussVorSteuernMonatCent)],
          ]
        : [
            ["Monatsrate gesamt", formatiereCent(e.finanzierung.rateGesamtCent)],
            ["Monatliche Belastung (Rate + Kosten)", formatiereCent(e.eigennutzung?.belastungMonatCent ?? null)],
          ],
      tilgung: tilgungZeilen(e),
      bestand: bestand
        ? {
            zeilen: [
              ["Kaltmiete im Monat", formatiereCent(bestand.heute.kaltmieteMonatCent), formatiereCent(bestand.mitKauf.kaltmieteMonatCent)],
              ["Darlehensraten im Monat", formatiereCent(bestand.heute.rateMonatCent), formatiereCent(bestand.mitKauf.rateMonatCent)],
              ["Überschuss vor Steuern im Monat", formatiereCent(bestand.heute.ueberschussMonatCent), formatiereCent(bestand.mitKauf.ueberschussMonatCent)],
              ["Verschuldung", formatiereCent(bestand.heute.schuldenCent), formatiereCent(bestand.mitKauf.schuldenCent)],
              ["Schulden / Jahreskaltmiete", formatiereFaktor(bestand.heute.schuldenFaktorHundertstel), formatiereFaktor(bestand.mitKauf.schuldenFaktorHundertstel)],
            ],
            annahme: `So gerechnet: ${bestand.annahme}`,
          }
        : null,
      steuer:
        o.steuer && vermietet
          ? [
              ["Abschreibung im Jahr", `${formatiereCent(vermietet.afaJahrCent)} (${formatiereProzent(vermietet.afaBp)})`],
              ["Steuerliches Ergebnis im 1. Jahr", formatiereCent(vermietet.steuerErgebnisJahr1Cent)],
              ["Angenommener Grenzsteuersatz", formatiereProzent(ein.vermietung.grenzsteuersatzBp)],
              ["Steuerwirkung im Jahr", formatiereCent(vermietet.steuerwirkungJahrCent)],
              ["Überschuss nach Steuern im Monat", formatiereCent(vermietet.ueberschussNachSteuernMonatCent)],
            ]
          : null,
      annahmen: [e.annahmen.kosten, e.annahmen.finanzierung, ...(vermietet ? [e.annahmen.vermietung.split(";")[0] + "."] : [e.annahmen.eigennutzung.split(";")[0] + "."])],
    };

    try {
      return await bankPdf(daten);
    } catch (fehler) {
      if (fehler instanceof RegelFehler) throw new RegelFehler(`Die Übersicht ließ sich nicht erzeugen: ${fehler.message}`);
      throw fehler;
    }
  });
  const hash = sha256(pdf);
  const datum = datumZuEingabe(stichtag);
  const neu = pruefeNeuesDokument({ titel: `Finanzierungsübersicht ${s.szenario.name} ${formatiereDatum(stichtag)}`.slice(0, 200), kategorie: "SONSTIGES", datum, wohnobjektId });
  const dateiname = `Finanzierungsuebersicht ${objekt.name} ${datum}.pdf`.replace(/[\\/:*?<>|"]/g, "-").replace(/\s+/g, " ");
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(tx, akteur, neu, { hash, dateiname, mimeTyp: "application/pdf", groesse: pdf.length }, { herkunft: `Finanzierungsuebersicht:${szenarioId}` });
      await auditEintrag(tx, akteur, "erzeugen", "Szenario", szenarioId, { zweck: "finanzierungsuebersicht", dokumentId: dok.id, bestand: o.bestand, steuer: o.steuer });
      return { dokumentId: dok.id, wohnobjektId, groesse: pdf.length };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
