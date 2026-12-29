// Stand der Nebenkostenabrechnung für den geführten Weg (Paket „nebenkosten“): Aufstellung, Zeiträume, Kostenvorschläge,
// Abweichungen, Vorauszahlungen, neue Vorauszahlung, Frist und Hinweise. Nur lesen.

import { bankFuerSchreiben } from "@/lib/schreiben/bankverbindung";
import { co2AnteilWirksam, summenAusPosten } from "@/lib/abrechnung";
import { nachRolleSortiert } from "@/lib/abrechnungs-rolle";
import { abweichungsMeldung, vorauszahlungsAbweichung } from "@/lib/buchung-sperre";
import { formatiereDatum, heute } from "@/lib/datum";
import { co2Stufe } from "@/lib/nebenkosten/co2-stufe";
import { aufstellung, bruchAus } from "@/lib/nebenkosten/aufstellung";
import { vorauszahlungenText } from "@/lib/nebenkosten/vorauszahlungen-text";
import { SCHREIBEN_VORLAGE } from "@/lib/nebenkosten/schreiben";
import { istNatuerlich, mengenBruch } from "@/lib/nebenkosten/schluessel";
import { gewuenschteAufteilung } from "@/lib/nebenkosten/verteilung";
import { grundsteuerAnteil } from "@/lib/grundsteuer-anteil";
import { anredeZeile } from "@/lib/schreiben/anrede";
import { istOhneKosten, ohneKostenText } from "@/lib/nebenkosten/ohne-kosten";
import { zeitraumZuLang } from "@/lib/nebenkosten/ergebnis";
import { fernablesungHinweis } from "@/lib/nebenkosten/fernablesung";
import { VERSENDET_ZUSATZ } from "@/lib/nebenkosten/pflichtangaben";
import { grenzVermerk, hinweisVersendet } from "@/lib/nebenkosten/stichtage";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { neueVorauszahlung, vorschlagEntfaellt } from "@/lib/nebenkosten/vorauszahlung-vorschlag";
import { empfaengerAnschrift, mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { AUFTEILUNG_TEXT, aufteilungVorgabe, istHeizOderWarmwasser, KOSTENART_SONSTIGE, zaehlerArtenFuer } from "@/lib/nebenkosten/kostenarten";
import { zaehlerGewichte } from "@/lib/nebenkosten/verbrauch";
import { tage } from "@/lib/nebenkosten/zeit";
import { RegelFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { EINTRAG_AUSWAHL, zuEintraegen } from "@/server/dokumente/eintrag";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { abrechnungFaelligAm } from "@/server/mietkonto/laden";
import { umlageHinweise } from "@/server/mietvertrag/umlage-hinweis";
import { ladeStichtagsFunde } from "@/server/nebenkosten/stichtage";
import { ladeOrtsBank } from "@/server/schreiben/bank";
import { co2FundZu, kostenBuchungen, ladeNebenkostenKontext, type NebenkostenKontext } from "./nebenkosten-kontext";
import { abweichungen, aufteilungsVorschlag, buchungQuelle, grundlageQuelle, mieterTeil, planeVerteilung } from "./nebenkosten-plan";
import { MELDUNG_NUR_NEBENKOSTEN, UNBEKANNT } from "./nebenkosten-gemeinsam";

// ---------------------------------------------------------------------------------------------------------------
// Lesen: Stand für den geführten Weg
// ---------------------------------------------------------------------------------------------------------------

export type HinweisTon = "warnung" | "info" | "fehler";
export interface Hinweis {
  /** feste Kennung für REST und MCP, nie umbenennen */
  kennung: string;
  ton: HinweisTon;
  text: string;
  /** betroffene Posten; fehlt = die ganze Abrechnung */
  postenIds?: string[];
}

/** Kostenvorschläge (Grundlage und Buchungen), noch nicht übernommen oder als gleichartig erkannt. */
export async function kostenVorschlaege(client: Tx | typeof db, k: NebenkostenKontext) {
  const posten = k.a.posten;
  const grundlage = (k.a.grundlage?.posten ?? [])
    .filter((g) => g.umlagefaehig && !posten.some((p) => p.grundlagePostenId === g.id))
    .map((g) => {
      const q = grundlageQuelle(g);
      const gleich = posten.find((p) => !p.grundlagePostenId && p.bezeichnung.trim().toLowerCase() === g.bezeichnung.trim().toLowerCase());
      return { id: g.id, bezeichnung: g.bezeichnung, betragCent: g.betragCent, kostenart: q.kostenart, anteilCent: mieterTeil(k, q)?.betragCent ?? null, gleicherPostenId: gleich?.id ?? null };
    });
  const orte = k.fall === "MEHRPARTEIEN" ? { wohnungId: k.a.wohnungId } : { wohnungId: k.a.wohnungId, wohnobjektId: k.a.wohnung.wohnobjekt.id };
  const verknuepft = new Set(posten.map((p) => p.buchungId).filter(Boolean));
  const buchungen = (await kostenBuchungen(client, orte, k.kostenzeitraum))
    .filter((b) => !verknuepft.has(b.id))
    .map((b) => {
      // Gleichartiger Posten ohne Herkunft (z. B. Grundsteuer aus der Grundsteuer der Einheit): verknüpfen statt verdoppeln.
      const gleich = b.kostenart
        ? posten.find((p) => !p.buchungId && !p.hauskostenpostenId && (p.kostenart === b.kostenart || (b.kostenart === 1 && p.grundsteuerId)))
        : null;
      return { ...b, anteilCent: mieterTeil(k, buchungQuelle(b, b.kostenart))?.betragCent ?? null, gleicherPostenId: gleich?.id ?? null };
    });
  return { grundlage, buchungen };
}

function hinweiseZu(k: NebenkostenKontext): Hinweis[] {
  const h: Hinweis[] = [];
  const w = k.a.wohnung;
  // Paket „kaution2“: Vorauszahlungen nach dem Versand nachgetragen (Regel 9 in src/lib/buchung-sperre.ts)
  const abweichung = k.vorauszahlung && vorauszahlungsAbweichung(k.a, k.vorauszahlung.gezahltCent);
  if (abweichung) h.push({ kennung: "VORAUSZAHLUNG_WEICHT_AB", ton: "warnung", text: abweichungsMeldung(abweichung) });
  if (k.frist.ampel !== "gruen" && k.a.status !== "VERSENDET" && k.a.status !== "ERLEDIGT") {
    h.push({
      kennung: "FRIST",
      ton: k.frist.ampel === "rot" ? "fehler" : "warnung",
      text:
        k.frist.ampel === "rot"
          ? `Die Frist zur Abrechnung lief am ${formatiereDatum(k.frist.frist)} ab (§ 556 Abs. 3 BGB). Eine Nachforderung ist in der Regel ausgeschlossen.`
          : `Die Abrechnung muss bis ${formatiereDatum(k.frist.frist)} beim Mieter sein (noch ${k.frist.tageBis} Tage).`,
    });
  }
  if (zeitraumZuLang(k.kostenzeitraum.von, k.kostenzeitraum.bis)) h.push({ kennung: "ZEITRAUM_ZU_LANG", ton: "fehler", text: "Der Abrechnungszeitraum ist länger als zwölf Monate; abzurechnen ist jährlich." });
  if (w.art !== "STELLPLATZ" && !w.wohnflaecheQm) h.push({ kennung: "WOHNFLAECHE_FEHLT", ton: "warnung", text: "Für diese Einheit ist keine Wohnfläche eingetragen." });
  if (k.fall === "WEG" && !k.a.grundlage) h.push({ kennung: "HAUSGELDABRECHNUNG_FEHLT", ton: "warnung", text: `Für ${k.a.jahr} ist keine Hausgeldabrechnung dieser Einheit erfasst. Sie ist die Grundlage im Fall einer Eigentumswohnung.` });
  if (k.fall === "MEHRPARTEIEN" && !k.hauskosten) h.push({ kennung: "HAUSKOSTEN_FEHLEN", ton: "warnung", text: `Für ${k.a.jahr} sind am Wohnobjekt keine Hauskosten erfasst.` });
  // Paket „wegweiser“: 0,00 € Kosten ergäben die vollen Vorauszahlungen als Guthaben
  if (istOhneKosten(k.a) && !istFesteAbrechnung(k.a)) h.push({ kennung: "OHNE_KOSTEN", ton: "warnung", text: ohneKostenText(k.a) });
  const wechsel = k.zeitraeume.length > 1;
  for (const p of k.a.posten) {
    if (p.kostenart === KOSTENART_SONSTIGE && (!p.bezeichnung.trim() || /^sonstige/i.test(p.bezeichnung.trim()))) {
      h.push({ kennung: "BEZEICHNUNG_UNGENAU", postenIds: [p.id], ton: "warnung", text: `Posten „${p.bezeichnung}“: Bei Kostenart 17 müssen die Kosten genau bezeichnet sein.` });
    }
    // Paket „schreiben2“: Zähler wären da, aber der Posten ist fest auf Tage bzw. Gradtage gestellt.
    if (wechsel && !p.aufteilungVermerk && (p.aufteilung === "TAGE" || p.aufteilung === "GRADTAGE") && aufteilungVorgabe(p.kostenart, p.bezeichnung) === "ZAEHLER" && !p.hauskostenpostenId) {
      const mitZaehlern = zaehlerGewichte(k.zaehler, zaehlerArtenFuer(p.kostenart, p.bezeichnung), k.kostenzeitraum, k.zeitraeume).ok;
      if (mitZaehlern) h.push({ kennung: "ZAEHLER_UNGENUTZT", postenIds: [p.id], ton: "info", text: `${p.bezeichnung}: Für den Mieterwechsel liegen Zählerstände vor, der Posten ist aber auf „${AUFTEILUNG_TEXT[p.aufteilung]}“ gestellt. Unter „Posten ändern“ bei der Aufteilung „Vorgabe der Kostenart“ wählen, dann rechnet die App nach Zählern.` });
    }
    if (wechsel && p.aufteilungVermerk && p.aufteilung !== "ZAEHLER") {
      h.push({ kennung: "AUFTEILUNG_ERSATZWEISE", postenIds: [p.id], ton: "warnung", text: `${p.bezeichnung}: ${p.aufteilungVermerk}. Der Vermerk steht im Schreiben.` });
    }
  }
  if (wechsel && k.zaehler.length === 0 && k.a.posten.some((p) => istHeizOderWarmwasser(p.kostenart) || p.kostenart === 2 || p.kostenart === 3)) {
    h.push({ kennung: "ZAEHLER_FEHLEN", ton: "warnung", text: "An der Einheit sind keine Zähler erfasst; verbrauchsabhängige Kosten werden ersatzweise nach Gradtagen bzw. Tagen geteilt." });
  }
  if (k.fall === "MEHRPARTEIEN" && k.a.posten.some((p) => istHeizOderWarmwasser(p.kostenart)) && !k.a.messdienst) {
    h.push({ kennung: "MESSDIENST_FEHLT", ton: "info", text: "Heizkosten im Mehrparteienhaus: Bitte die Abrechnung des Messdienstes zugrunde legen (Feld „Messdienst“); die App verteilt Heizkosten eines Hauses nicht selbst." });
  }
  const umlage = k.a.posten.filter((p) => p.umlagefaehig);
  const ohneGesamt = umlage.filter((p) => p.umlageschluessel === "HAUSVERWALTUNG" && p.gesamtbetragCent !== null && p.gesamtbetragCent === p.einheitBetragCent && Number(p.anteilZaehler) === Number(p.anteilNenner));
  if (ohneGesamt.length > 0) {
    h.push({ kennung: "GESAMTKOSTEN_FEHLEN", postenIds: ohneGesamt.map((p) => p.id), ton: "warnung", text: `Gesamtkosten des Hauses fehlen bei: ${ohneGesamt.map((p) => p.bezeichnung).join(", ")}. Im Schreiben bleibt die Spalte „Haus gesamt“ dort leer. Bitte an der Hausgeldabrechnung bzw. unter „Posten ändern“ Gesamtbetrag und Anteil eintragen.` });
  }
  if (umlage.length > 0 && k.a.umlagefaehigCent !== null && summenAusPosten(k.a.posten).umlagefaehigCent !== k.a.umlagefaehigCent) {
    h.push({ kennung: "SUMME_WEICHT_AB", ton: "warnung", text: "Die Summe der Posten weicht von den umlagefähigen Kosten der Abrechnung ab; das Schreiben nennt die Differenz als eigene Zeile. Bitte die Beträge prüfen." });
  }
  if (k.personen === null && k.a.posten.some((p) => p.umlageschluessel === "PERSONEN")) {
    h.push({ kennung: "PERSONEN_FEHLEN", postenIds: k.a.posten.filter((p) => p.umlageschluessel === "PERSONEN").map((p) => p.id), ton: "warnung", text: "Für den Schlüssel „Personen“ fehlt die Personenzahl am Mietverhältnis (mit 1 gerechnet)." });
  }
  return h;
}

/** Gesamtbetrag und Zeitanteil der Posten aus der erfassten Grundsteuer (sie speichern nur Betrag und Text). */
async function grundsteuerAngaben(k: NebenkostenKontext) {
  const posten = k.a.posten.filter((p) => p.grundsteuerId && p.umlageschluessel === null);
  const aus = new Map<string, { umlageschluessel: "DIREKT"; gesamtbetragCent: number; einheitBetragCent: number; anteil: { zaehler: number; nenner: number }; aufteilung: "TAGE"; zeit: { zaehler: number; nenner: number } }>();
  if (posten.length === 0) return aus;
  const zeilen = await db.grundsteuer.findMany({ where: { id: { in: posten.map((p) => p.grundsteuerId!) } }, select: { id: true, jahr: true, betragCent: true } });
  for (const p of posten) {
    const g = zeilen.find((x) => x.id === p.grundsteuerId);
    const a = g ? grundsteuerAnteil(g.betragCent, g.jahr, k.zeitraum) : null;
    // Nur wenn der Posten noch zur Grundsteuer passt; sonst bleibt es beim gespeicherten Text.
    if (!g || !a || a.betragCent !== p.betragCent) continue;
    aus.set(p.id, {
      umlageschluessel: "DIREKT",
      gesamtbetragCent: g.betragCent,
      einheitBetragCent: g.betragCent,
      anteil: { zaehler: 1, nenner: 1 },
      aufteilung: "TAGE",
      zeit: { zaehler: a.tage, nenner: a.jahrestage },
    });
  }
  return aus;
}

/** Anteil in natürlichen Mengen für das Formular „Posten ändern“. */
function anteilFuerEingabe(p: NebenkostenKontext["a"]["posten"][number]) {
  const b = bruchAus(p.anteilZaehler, p.anteilNenner);
  const m = b && p.umlageschluessel ? mengenBruch(p.umlageschluessel, b, istNatuerlich(p)) : b;
  return { anteilZaehler: m?.zaehler ?? null, anteilNenner: m?.nenner ?? null };
}

/**
 * PDF-Dokumente dieser Abrechnung und ihrer Grundlage (Hausgeldabrechnung derselben Einheit) als mögliche Anlage, zuerst mit
 * der Rolle „Heizkostenabrechnung“; ohne erzeugte Anschreiben.
 */
async function anlagenAuswahl(k: NebenkostenKontext) {
  const zeilen = await db.dokument.findMany({
    where: { abrechnungId: { in: [k.a.id, ...(k.a.grundlage ? [k.a.grundlage.id] : [])] }, mimeTyp: "application/pdf", OR: [{ abrechnungsRolle: null }, { abrechnungsRolle: { not: "ANSCHREIBEN" } }] },
    select: EINTRAG_AUSWAHL,
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  return nachRolleSortiert(await zuEintraegen(db, zeilen)).sort((a, b) => Number(b.abrechnungsRolle === "HEIZKOSTENABRECHNUNG") - Number(a.abrechnungsRolle === "HEIZKOSTENABRECHNUNG"));
}

/**
 * Paket „stichtage“: Posten mit gesetzlichem Stichtag (mit Vorschlag der Aufteilung), fehlende CO2-Angaben (Paket „co2angaben“) und der
 * Prüfpunkt zur Fernablesung. An einer versendeten Abrechnung nur ein dezenter Hinweis zu Stichtag und CO2-Angaben.
 */
async function stichtageZu(k: NebenkostenKontext) {
  const fest = istFesteAbrechnung(k.a);
  const funde = [];
  for (const f of await ladeStichtagsFunde(db, k.a)) funde.push({ ...f, vorschlag: !fest && f.stand === "offen" && f.lage === "darin" ? await aufteilungsVorschlag(db, k, f.postenId, f.regel) : null });
  const hinweise: Hinweis[] = funde.filter((f) => f.stand === "offen").map((f) => ({ kennung: "STICHTAG", postenIds: [f.postenId], ...(fest ? { ton: "info", text: hinweisVersendet(f) } : { ton: "warnung", text: f.text }) }));
  const co2 = co2FundZu(k);
  if (co2?.stand === "offen") hinweise.push({ kennung: "CO2_ANGABEN", postenIds: co2.postenIds, ton: fest ? "info" : "warnung", text: fest ? `${co2.text} ${VERSENDET_ZUSATZ}` : co2.text });
  const heizung = !fest && k.a.posten.some((p) => p.umlagefaehig && istHeizOderWarmwasser(p.kostenart)) ? fernablesungHinweis(k.a.wohnung.wohnobjekt, k.zeitraum, heute()) : null;
  if (heizung) hinweise.push({ kennung: "FERNABLESUNG", postenIds: k.a.posten.filter((p) => p.umlagefaehig && istHeizOderWarmwasser(p.kostenart)).map((p) => p.id), ...heizung });
  return { funde, co2, heizung, hinweise };
}

/** Alle Hinweise einer Nebenkostenabrechnung, wie der geführte Weg sie oben zeigt. */
async function alleHinweise(k: NebenkostenKontext, stichtage: readonly Hinweis[]): Promise<Hinweis[]> {
  const umlage = k.a.mietverhaeltnisId ? await umlageHinweise(db, k.a.mietverhaeltnisId, k.a.posten) : [];
  return [...hinweiseZu(k), ...stichtage, ...umlage.map((u): Hinweis => ({ kennung: "UMLAGESCHLUESSEL", postenIds: [u.postenId], ton: "warnung", text: u.text }))];
}

/** Paket „co2angaben“: dieselben Hinweise als Liste für REST und MCP (nur lesen); an einer Hausgeldabrechnung nur die Stichtage. */
export async function holeAbrechnungsHinweise(akteur: Akteur, abrechnungId: string): Promise<Hinweis[]> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId }, "lesen", UNBEKANNT);
  const k = await ladeNebenkostenKontext(db, abrechnungId);
  if (k.a.art === "NEBENKOSTEN") return alleHinweise(k, (await stichtageZu(k)).hinweise);
  return (await ladeStichtagsFunde(db, k.a)).filter((f) => f.stand === "offen").map((f) => ({ kennung: "STICHTAG", postenIds: [f.postenId], ton: "warnung", text: f.text }));
}

/** Vermerk des Postens samt Grenze durch einen Stichtag; steht in Verteilung und Schreiben. */
const vermerkMitGrenze = (p: { aufteilungVermerk: string | null; umlagefaehigBis: Date | null }) => [p.aufteilungVermerk, grenzVermerk(p.umlagefaehigBis)].filter(Boolean).join("; ") || null;

/** Alles für den geführten Weg und die Ansicht der Abrechnung. */
export async function holeNebenkostenStand(akteur: Akteur, abrechnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId }, "lesen", UNBEKANNT);
  const k = await ladeNebenkostenKontext(db, abrechnungId);
  if (k.a.art !== "NEBENKOSTEN" || !k.a.mietverhaeltnisId) throw new RegelFehler(MELDUNG_NUR_NEBENKOSTEN);
  const [vorschlaege, plan] = await Promise.all([kostenVorschlaege(db, k), planeVerteilung(db, k)]);
  const grundsteuern = await grundsteuerAngaben(k);
  const stichtage = await stichtageZu(k);
  const zeilen = aufstellung(
    k.a.posten.map((p) => ({
      ...p,
      anteil: bruchAus(p.anteilZaehler, p.anteilNenner),
      zeit: bruchAus(p.zeitZaehler, p.zeitNenner),
      natuerlich: istNatuerlich(p),
      zeitInTagen: p.hauskostenpostenId === null,
      aufteilungVermerk: vermerkMitGrenze(p),
      ...(grundsteuern.get(p.id) ?? {}),
    })),
    k.a.wohnung.art,
  ).map((z, i) => {
    // Grundsteuer der Einheit laut Bescheid: der Betrag gilt nur für sie (Paket „schreiben2“).
    const p = k.a.posten.filter((x) => x.umlagefaehig)[i];
    return p.grundsteuerId ? { ...z, verteilung: "direkt laut Bescheid" } : z;
  });
  const mietzeitTage = k.mietzeit ? tage(k.mietzeit) : 0;
  const co2 = co2AnteilWirksam({ ...k.a, co2AnteilVermieterProzent: k.a.co2AnteilVermieterProzent?.toString() ?? null }) ?? 0;
  const mv = k.a.mietverhaeltnis;
  // Paket „schreiben“: Vorschlag aus den Jahreskosten der Einheit, nicht für beendete Mietverhältnisse.
  const entfaellt = mv ? vorschlagEntfaellt(mv.ende, k.kostenzeitraum.bis, heute()) : null;
  const vorschlag = entfaellt
    ? null
    : neueVorauszahlung({
        posten: k.a.posten.map((p) => ({
          bezeichnung: p.bezeichnung,
          // Paket „stichtage“: Was nur bis zu einem Stichtag umlagefähig war, fällt künftig nicht mehr an.
          umlagefaehig: p.umlagefaehig && !p.umlagefaehigBis,
          kostenart: p.kostenart,
          betragCent: p.betragCent,
          gesamtbetragCent: p.gesamtbetragCent,
          einheitBetragCent: p.einheitBetragCent,
          anteil: p.anteilZaehler !== null && p.anteilNenner !== null ? { zaehler: Number(p.anteilZaehler), nenner: Number(p.anteilNenner) } : null,
          zeit: p.zeitZaehler !== null && p.zeitNenner !== null ? { zaehler: Number(p.zeitZaehler), nenner: Number(p.zeitNenner) } : null,
        })),
        co2AnteilCent: co2,
        zeitraumTage: tage(k.kostenzeitraum),
        mietzeitTage,
      });
  const neueAnschrift = mv ? { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt } : null;
  const mietsache = mietsacheAnschrift(k.a.wohnung, k.a.wohnung.wohnobjekt);
  const bankHinterlegt = bankFuerSchreiben(await ladeOrtsBank(db, k.a.wohnungId), (await vermieterDerEinheit(db, k.a.wohnungId)).vermieter) !== null;
  const stufe = k.a.vorauszahlungStufeId ? await db.mietstufe.findUnique({ where: { id: k.a.vorauszahlungStufeId }, select: { id: true, gueltigAb: true, nebenkostenVorauszahlungCent: true } }) : null;
  return {
    abrechnung: {
      id: k.a.id,
      version: k.a.version,
      jahr: k.a.jahr,
      status: k.a.status,
      zeitraumVon: k.a.zeitraumVon,
      zeitraumBis: k.a.zeitraumBis,
      umlagefaehigCent: k.a.umlagefaehigCent,
      nichtUmlagefaehigCent: k.a.nichtUmlagefaehigCent,
      vorauszahlungenCent: k.a.vorauszahlungenCent,
      vorauszahlungGrundlage: k.a.vorauszahlungGrundlage,
      ergebnisCent: k.a.ergebnisCent,
      co2KostenCent: k.a.co2KostenCent,
      co2AnteilVermieterProzent: k.a.co2AnteilVermieterProzent?.toString() ?? null,
      messdienst: k.a.messdienst,
      versendetAm: k.a.versendetAm,
      ergebnisFaelligAm: k.a.ergebnisFaelligAm,
      /** Fälligkeit im Mietkonto (nur versendet bzw. erledigt), sonst null */
      faelligImKonto: k.a.status === "VERSENDET" || k.a.status === "ERLEDIGT" ? abrechnungFaelligAm(k.a) : null,
      vorauszahlungenText: mv && k.mietzeit ? vorauszahlungenText(k.a.vorauszahlungGrundlage, k.a.vorauszahlungenCent, k.mietzeit, mv.mietstufen) : null,
      co2Stufe: co2Stufe(k.a.co2AnteilVermieterProzent?.toString() ?? null),
      co2AnteilVermieterCent: co2 || null,
      personen: k.a.personen,
      grundlage: k.a.grundlage ? { id: k.a.grundlage.id, jahr: k.a.grundlage.jahr } : null,
    },
    mietverhaeltnis: k.a.mietverhaeltnis
      ? {
          id: k.a.mietverhaeltnis.id,
          mieter: k.a.mietverhaeltnis.mieter.map((m) => m.name),
          /** mit Angaben zur Anrede, für das Schreiben */
          briefMieter: k.a.mietverhaeltnis.mieter,
          anredeZeile: anredeZeile(k.a.mietverhaeltnis.mieter),
          personen: k.a.mietverhaeltnis.personen,
          beginn: k.a.mietverhaeltnis.beginn,
          ende: k.a.mietverhaeltnis.ende,
          anschriftNachAuszug: neueAnschrift,
        }
      : null,
    wohnung: {
      id: k.a.wohnung.id,
      bezeichnung: k.a.wohnung.bezeichnung,
      art: k.a.wohnung.art,
      wohnflaecheQm: k.a.wohnung.wohnflaecheQm === null ? null : Number(k.a.wohnung.wohnflaecheQm),
      wohnobjekt: k.a.wohnung.wohnobjekt,
      /** Anschrift der Mietsache für Schreiben (`mietsacheAnschrift`) */
      anschrift: mietsache,
    },
    personen: k.personen,
    fall: k.fall,
    kostenzeitraum: k.kostenzeitraum,
    mietzeit: k.mietzeit,
    mietzeitTage,
    zeitraeume: k.zeitraeume.map((p) => ({
      ...p,
      mieter: k.a.wohnung.mietverhaeltnisse.find((m) => m.id === p.mietverhaeltnisId)?.mieter.map((x) => x.name) ?? [],
    })),
    hauskosten: k.hauskosten,
    posten: k.a.posten.map((p, i) => ({
      id: p.id,
      bezeichnung: p.bezeichnung,
      betragCent: p.betragCent,
      umlagefaehig: p.umlagefaehig,
      kostenart: p.kostenart,
      umlageschluessel: p.umlageschluessel,
      gesamtbetragCent: p.gesamtbetragCent,
      ...anteilFuerEingabe(p),
      mengenEinheit: p.mengenEinheit,
      aufteilung: p.aufteilung,
      /** gewählte Aufteilung für das Formular (null = Vorgabe der Kostenart) */
      aufteilungGewaehlt: gewuenschteAufteilung(p),
      aufteilungVermerk: vermerkMitGrenze(p),
      /** Aufteilung bei Teil-Mietzeit, wie das Schreiben sie nennt (Grundsteuer: nach Tagen) */
      aufteilungImSchreiben: p.aufteilung ?? (grundsteuern.has(p.id) ? ("TAGE" as const) : null),
      steuerermaessigung: p.steuerermaessigung,
      lohnanteilCent: p.lohnanteilCent,
      herkunft: p.grundlagePostenId ? "Hausgeldabrechnung" : p.buchungId ? "Buchung" : p.hauskostenpostenId ? "Hauskosten" : p.grundsteuerId ? "Grundsteuer" : p.dokumentId ? "KI-Vorschlag" : null,
      /** Paket „stichtage“ */
      stichtage: stichtage.funde.filter((f) => f.postenId === p.id),
      heizungHinweis: stichtage.heizung !== null && p.umlagefaehig && istHeizOderWarmwasser(p.kostenart),
      zeile: p.umlagefaehig ? zeilen[k.a.posten.filter((x, j) => x.umlagefaehig && j < i).length] : null,
    })),
    vorschlaege,
    abweichungen: abweichungen(k, plan).map((x) => ({ postenId: x.postenId, bezeichnung: x.daten.bezeichnung, bisherCent: x.bisherCent, neuCent: x.daten.betragCent })),
    vorauszahlung: k.vorauszahlung,
    neueVorauszahlung: vorschlag,
    /** Grund, warum es keinen Vorschlag gibt (beendetes Mietverhältnis) */
    vorschlagEntfaellt: entfaellt,
    /** Anschriftfeld eines heute erzeugten Schreibens (`empfaengerAnschrift`); das PDF rechnet mit seinem Datum neu */
    /** ob ein Vermieter der Einheit eine Bankverbindung hat (nur ja/nein, ohne IBAN) */
    bankHinterlegt,
    empfaenger: empfaengerAnschrift({ mietsache, ende: mv?.ende ?? null, neu: neueAnschrift }, heute()),
    neueVorauszahlungStufe: stufe,
    frist: k.frist,
    /** Version und Stand des Mustertexts (steht nicht auf dem Papier) */
    vorlage: SCHREIBEN_VORLAGE,
    /** Dokumente der Abrechnung und ihrer Grundlage, die als Anlage in Frage kommen */
    anlagen: await anlagenAuswahl(k),
    hinweise: await alleHinweise(k, stichtage.hinweise),
    /** Paket „co2angaben“ */
    co2: stichtage.co2,
  };
}

export type NebenkostenStand = Awaited<ReturnType<typeof holeNebenkostenStand>>;
