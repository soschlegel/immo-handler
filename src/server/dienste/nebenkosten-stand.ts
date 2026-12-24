// Stand der Nebenkostenabrechnung für den geführten Weg (Paket „nebenkosten“): Aufstellung, Zeiträume, Kostenvorschläge,
// Abweichungen, Vorauszahlungen, neue Vorauszahlung, Frist und Hinweise. Nur lesen.

import { bankFuerSchreiben } from "@/lib/schreiben/bankverbindung";
import { co2AnteilWirksam } from "@/lib/abrechnung";
import { abweichungsMeldung, vorauszahlungsAbweichung } from "@/lib/buchung-sperre";
import { formatiereDatum, heute } from "@/lib/datum";
import { aufstellung } from "@/lib/nebenkosten/aufstellung";
import { zeitraumZuLang } from "@/lib/nebenkosten/ergebnis";
import { neueVorauszahlung, vorschlagEntfaellt } from "@/lib/nebenkosten/vorauszahlung-vorschlag";
import { empfaengerAnschrift } from "@/lib/schreiben/empfaenger";
import { istHeizOderWarmwasser, KOSTENART_SONSTIGE } from "@/lib/nebenkosten/kostenarten";
import { tage } from "@/lib/nebenkosten/zeit";
import { RegelFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { kostenBuchungen, ladeNebenkostenKontext, type NebenkostenKontext } from "./nebenkosten-kontext";
import { abweichungen, buchungQuelle, grundlageQuelle, mieterTeil, planeVerteilung } from "./nebenkosten-plan";
import { MELDUNG_NUR_NEBENKOSTEN, UNBEKANNT } from "./nebenkosten-gemeinsam";

// ---------------------------------------------------------------------------------------------------------------
// Lesen: Stand für den geführten Weg
// ---------------------------------------------------------------------------------------------------------------

export type HinweisTon = "warnung" | "info" | "fehler";
export interface Hinweis {
  ton: HinweisTon;
  text: string;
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
  if (abweichung) h.push({ ton: "warnung", text: abweichungsMeldung(abweichung) });
  if (k.frist.ampel !== "gruen" && k.a.status !== "VERSENDET" && k.a.status !== "ERLEDIGT") {
    h.push({
      ton: k.frist.ampel === "rot" ? "fehler" : "warnung",
      text:
        k.frist.ampel === "rot"
          ? `Die Frist zur Abrechnung lief am ${formatiereDatum(k.frist.frist)} ab (§ 556 Abs. 3 BGB). Eine Nachforderung ist in der Regel ausgeschlossen.`
          : `Die Abrechnung muss bis ${formatiereDatum(k.frist.frist)} beim Mieter sein (noch ${k.frist.tageBis} Tage).`,
    });
  }
  if (zeitraumZuLang(k.kostenzeitraum.von, k.kostenzeitraum.bis)) h.push({ ton: "fehler", text: "Der Abrechnungszeitraum ist länger als zwölf Monate; abzurechnen ist jährlich." });
  if (w.art !== "STELLPLATZ" && !w.wohnflaecheQm) h.push({ ton: "warnung", text: "Für diese Einheit ist keine Wohnfläche eingetragen." });
  if (k.fall === "WEG" && !k.a.grundlage) h.push({ ton: "warnung", text: `Für ${k.a.jahr} ist keine Hausgeldabrechnung dieser Einheit erfasst. Sie ist die Grundlage im Fall einer Eigentumswohnung.` });
  if (k.fall === "MEHRPARTEIEN" && !k.hauskosten) h.push({ ton: "warnung", text: `Für ${k.a.jahr} sind am Wohnobjekt keine Hauskosten erfasst.` });
  const wechsel = k.zeitraeume.length > 1;
  for (const p of k.a.posten) {
    if (p.kostenart === KOSTENART_SONSTIGE && (!p.bezeichnung.trim() || /^sonstige/i.test(p.bezeichnung.trim()))) {
      h.push({ ton: "warnung", text: `Posten „${p.bezeichnung}“: Bei Kostenart 17 müssen die Kosten genau bezeichnet sein.` });
    }
    if (wechsel && p.aufteilungVermerk && p.aufteilung !== "ZAEHLER") {
      h.push({ ton: "warnung", text: `${p.bezeichnung}: ${p.aufteilungVermerk}. Der Vermerk steht im Schreiben.` });
    }
  }
  if (wechsel && k.zaehler.length === 0 && k.a.posten.some((p) => istHeizOderWarmwasser(p.kostenart) || p.kostenart === 2 || p.kostenart === 3)) {
    h.push({ ton: "warnung", text: "An der Einheit sind keine Zähler erfasst; verbrauchsabhängige Kosten werden ersatzweise nach Gradtagen bzw. Tagen geteilt." });
  }
  if (k.fall === "MEHRPARTEIEN" && k.a.posten.some((p) => istHeizOderWarmwasser(p.kostenart)) && !k.a.messdienst) {
    h.push({ ton: "info", text: "Heizkosten im Mehrparteienhaus: Bitte die Abrechnung des Messdienstes zugrunde legen (Feld „Messdienst“); die App verteilt Heizkosten eines Hauses nicht selbst." });
  }
  if (k.personen === null && k.a.posten.some((p) => p.umlageschluessel === "PERSONEN")) {
    h.push({ ton: "warnung", text: "Für den Schlüssel „Personen“ fehlt die Personenzahl am Mietverhältnis (mit 1 gerechnet)." });
  }
  return h;
}

/** Alles für den geführten Weg und die Ansicht der Abrechnung. */
export async function holeNebenkostenStand(akteur: Akteur, abrechnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId }, "lesen", UNBEKANNT);
  const k = await ladeNebenkostenKontext(db, abrechnungId);
  if (k.a.art !== "NEBENKOSTEN" || !k.a.mietverhaeltnisId) throw new RegelFehler(MELDUNG_NUR_NEBENKOSTEN);
  const [vorschlaege, plan] = await Promise.all([kostenVorschlaege(db, k), planeVerteilung(db, k)]);
  const zeilen = aufstellung(
    k.a.posten.map((p) => ({
      ...p,
      anteil: p.anteilZaehler !== null && p.anteilNenner !== null ? { zaehler: Number(p.anteilZaehler), nenner: Number(p.anteilNenner) } : null,
      zeit: p.zeitZaehler !== null && p.zeitNenner !== null ? { zaehler: Number(p.zeitZaehler), nenner: Number(p.zeitNenner) } : null,
    })),
  );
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
          umlagefaehig: p.umlagefaehig,
          kostenart: p.kostenart,
          betragCent: p.betragCent,
          gesamtbetragCent: p.gesamtbetragCent,
          anteil: p.anteilZaehler !== null && p.anteilNenner !== null ? { zaehler: Number(p.anteilZaehler), nenner: Number(p.anteilNenner) } : null,
          zeit: p.zeitZaehler !== null && p.zeitNenner !== null ? { zaehler: Number(p.zeitZaehler), nenner: Number(p.zeitNenner) } : null,
        })),
        co2AnteilCent: co2,
        zeitraumTage: tage(k.kostenzeitraum),
        mietzeitTage,
      });
  const neueAnschrift = mv ? { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt } : null;
  const mietsache = { strasse: k.a.wohnung.wohnobjekt.strasse, plz: k.a.wohnung.wohnobjekt.plz, ort: k.a.wohnung.wohnobjekt.ort };
  const bankHinterlegt = bankFuerSchreiben((await vermieterDerEinheit(db, k.a.wohnungId)).vermieter) !== null;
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
      co2AnteilVermieterCent: co2 || null,
      personen: k.a.personen,
      grundlage: k.a.grundlage ? { id: k.a.grundlage.id, jahr: k.a.grundlage.jahr } : null,
    },
    mietverhaeltnis: k.a.mietverhaeltnis
      ? {
          id: k.a.mietverhaeltnis.id,
          mieter: k.a.mietverhaeltnis.mieter.map((m) => m.name),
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
      anteilZaehler: p.anteilZaehler === null ? null : Number(p.anteilZaehler),
      anteilNenner: p.anteilNenner === null ? null : Number(p.anteilNenner),
      aufteilung: p.aufteilung,
      aufteilungVermerk: p.aufteilungVermerk,
      steuerermaessigung: p.steuerermaessigung,
      lohnanteilCent: p.lohnanteilCent,
      herkunft: p.grundlagePostenId ? "Hausgeldabrechnung" : p.buchungId ? "Buchung" : p.hauskostenpostenId ? "Hauskosten" : p.grundsteuerId ? "Grundsteuer" : p.dokumentId ? "KI-Vorschlag" : null,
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
    hinweise: hinweiseZu(k),
  };
}

export type NebenkostenStand = Awaited<ReturnType<typeof holeNebenkostenStand>>;
