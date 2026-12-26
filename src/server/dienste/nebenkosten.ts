// Nebenkostenabrechnung erstellen (Paket „nebenkosten“, Entscheidungen des Eigentümers vom 22.12.2026): geführter Weg
// Zeitraum → Kosten → Verteilung → Vorauszahlungen → Ergebnis. Die Abrechnung ist eine NEBENKOSTEN-Abrechnung wie
// bisher; dieser Dienst füllt sie aus Kostenquellen (Grundlage, Buchungen, Hauskosten) und rechnet Verteilung,
// Vorauszahlungen und Ergebnis. Nichts geschieht von selbst: jede Änderung auf Knopfdruck, mit baseVersion und
// AuditLog; versendete und erledigte Abrechnungen bleiben unverändert.
//
// Rechte wie beim Ändern der Abrechnung (`verlangeOrt` mit `abrechnungId` bzw. `mietverhaeltnisId`).

import { z } from "zod";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { AUFTEILUNGEN, KOSTENARTEN, type Aufteilung } from "@/lib/nebenkosten/kostenarten";
import { UMLAGESCHLUESSEL } from "@/lib/nebenkosten/schluessel";
import { begrenze, regelnFuer } from "@/lib/nebenkosten/stichtage";
import { anteilCent } from "@/lib/nebenkosten/teilen";
import { schnitt } from "@/lib/nebenkosten/zeit";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { legeAbrechnungAn } from "./abrechnungen";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { kostenzeitraum, ladeNebenkostenKontext } from "./nebenkosten-kontext";
import { abweichungen, buchungQuelle, grundlageQuelle, mieterTeil, planeVerteilung, postenZuDaten, type GeplanterPosten } from "./nebenkosten-plan";
import { euroOpt, ganzzahlOpt, optText } from "./schemata";
import { lohnTeil, MV_UNBEKANNT, naechsteReihenfolge, nimmVersion, pruefeBearbeitbar, rechneErgebnisNeu, UNBEKANNT, wendePlanAn } from "./nebenkosten-gemeinsam";
import { kostenVorschlaege } from "./nebenkosten-stand";

export { MELDUNG_NUR_NEBENKOSTEN, rechneErgebnisNeu } from "./nebenkosten-gemeinsam";
export { holeNebenkostenStand, type NebenkostenStand } from "./nebenkosten-stand";
export { setzeNebenkostenVorauszahlungen, uebernimmNeueVorauszahlung } from "./nebenkosten-vorauszahlung";

// ---------------------------------------------------------------------------------------------------------------
// Erstellen
// ---------------------------------------------------------------------------------------------------------------

const erstellenSchema = z.object({ jahr: ganzzahlOpt(1900, 2200, "Bitte ein Jahr wie 2025 angeben.").refine((j) => j !== null, "Bitte ein Jahr wie 2025 angeben.") });

/**
 * Legt die Nebenkostenabrechnung eines Mietverhältnisses für ein Jahr als Entwurf an (oder liefert die vorhandene):
 * Zeitraum = Mietzeit in der Abrechnungsperiode, bei einer WEG die Hausgeldabrechnung des Jahres als Grundlage mit
 * ihren umlagefähigen Posten, im Mehrparteienhaus der Anteil an den Hauskosten. Vorauszahlungen nach der Vorgabe.
 */
export async function erstelleNebenkostenabrechnung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown): Promise<{ id: string; neu: boolean }> {
  verlangeSchreiben(akteur);
  const { jahr } = pruefe(erstellenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id: mietverhaeltnisId },
    select: { id: true, beginn: true, ende: true, wohnungId: true, wohnung: { select: { wohnobjektId: true, wohnobjekt: { select: { weg: true, status: true } } } } },
  });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  if (mv.wohnung.wohnobjekt.status !== "BESTAND") throw new RegelFehler("Kaufkandidaten haben keine Nebenkostenabrechnung.");
  const vorhanden = await db.abrechnung.findFirst({ where: { art: "NEBENKOSTEN", mietverhaeltnisId, jahr: jahr! }, select: { id: true } });
  if (vorhanden) return { id: vorhanden.id, neu: false };

  const [grundlage, hauskosten] = await Promise.all([
    mv.wohnung.wohnobjekt.weg
      ? db.abrechnung.findFirst({ where: { art: "HAUSGELD", wohnungId: mv.wohnungId, jahr: jahr! }, select: { id: true, zeitraumVon: true, zeitraumBis: true } })
      : null,
    db.hauskosten.findUnique({ where: { wohnobjektId_jahr: { wohnobjektId: mv.wohnung.wohnobjektId, jahr: jahr! } }, select: { zeitraumVon: true, zeitraumBis: true } }),
  ]);
  const jahrZeitraum = { jahr: jahr!, zeitraumVon: new Date(Date.UTC(jahr!, 0, 1)), zeitraumBis: new Date(Date.UTC(jahr!, 11, 31)) };
  const kosten = kostenzeitraum(jahrZeitraum, grundlage, hauskosten);
  const mietzeit = schnitt(kosten, mv);
  if (!mietzeit) {
    throw new EingabeFehler({ jahr: `Das Mietverhältnis bestand im Abrechnungszeitraum ${formatiereDatum(kosten.von)} – ${formatiereDatum(kosten.bis)} an keinem Tag.` });
  }
  const a = await legeAbrechnungAn(akteur, mv.wohnungId, {
    art: "NEBENKOSTEN",
    jahr: jahr!,
    zeitraumVon: datumZuEingabe(mietzeit.von),
    zeitraumBis: datumZuEingabe(mietzeit.bis),
    mietverhaeltnisId,
    grundlageId: grundlage?.id ?? "",
  });
  await db.$transaction(async (tx) => {
    const k = await ladeNebenkostenKontext(tx, a.id);
    const plan: GeplanterPosten[] = [];
    for (const g of k.a.grundlage?.posten ?? []) {
      if (!g.umlagefaehig) continue;
      const t = mieterTeil(k, grundlageQuelle(g));
      if (t) {
        plan.push({
          postenId: null,
          daten: { ...t, grundlagePostenId: g.id, steuerermaessigung: g.steuerermaessigung, lohnanteilCent: lohnTeil(g.lohnanteilCent, t.betragCent, g.betragCent) },
          bisherCent: null,
        });
      }
    }
    plan.push(...(await planeVerteilung(tx, k)).filter((x) => x.postenId === null));
    await wendePlanAn(tx, a.id, plan);
    await tx.abrechnung.update({ where: { id: a.id }, data: { vorauszahlungGrundlage: k.vorauszahlung?.grundlage ?? "SOLL" } });
    await rechneErgebnisNeu(tx, a.id);
    await auditEintrag(tx, akteur, "nebenkosten_erstellen", "Abrechnung", a.id, { mietverhaeltnisId, jahr, fall: k.fall, posten: plan.length });
  });
  return { id: a.id, neu: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Kosten übernehmen
// ---------------------------------------------------------------------------------------------------------------

const auswahl = z.object({ id: z.string().trim().min(1).max(50), an: z.union([z.boolean(), z.string()]).optional(), kostenart: z.union([z.number(), z.string()]).optional() });
const uebernahmeSchema = z.object({
  grundlage: z.array(auswahl).max(400).default([]),
  buchungen: z.array(auswahl).max(400).default([]),
});
const gewaehlt = (x: z.output<typeof auswahl>) => x.an === undefined || x.an === true || x.an === "on" || x.an === "true";
function kostenartAus(w: unknown, feld: string): number | null {
  if (w === undefined || w === "" || w === null) return null;
  const n = Number(w);
  if (!Number.isInteger(n) || n < 1 || n > 17) throw new EingabeFehler({ [feld]: "Bitte eine Kostenart 1–17 wählen." });
  return n;
}

/**
 * Übernimmt gewählte Posten der Grundlage und gewählte Ausgabe-Buchungen als Posten (Teil des Mietverhältnisses,
 * Herkunft verknüpft). Ist ein gleichartiger Posten ohne Herkunft schon da, wird er verknüpft statt verdoppelt (Agent,
 * Erfahrung aus der doppelten Grundsteuer): bei Buchungen gleiche Kostenart, bei der Grundlage gleiche Bezeichnung.
 */
export async function uebernimmKosten(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const k = await ladeNebenkostenKontext(tx, abrechnungId);
    pruefeBearbeitbar(k.a);
    await nimmVersion(tx, abrechnungId, version);
    const vorschlaege = await kostenVorschlaege(tx, k);
    const plan: GeplanterPosten[] = [];
    let verknuepft = 0;
    for (const [i, x] of d.grundlage.entries()) {
      if (!gewaehlt(x)) continue;
      const g = k.a.grundlage?.posten.find((p) => p.id === x.id && p.umlagefaehig);
      const v = vorschlaege.grundlage.find((y) => y.id === x.id);
      if (!g || !v) throw new EingabeFehler({ [`grundlage.${i}.id`]: "Dieser Posten der Grundlage ist nicht (mehr) wählbar. Bitte die Seite neu laden." });
      const kostenart = kostenartAus(x.kostenart, `grundlage.${i}.kostenart`) ?? v.kostenart;
      const t = mieterTeil(k, { ...grundlageQuelle(g), kostenart });
      if (!t) continue;
      plan.push({
        postenId: v.gleicherPostenId,
        daten: { ...t, grundlagePostenId: g.id, steuerermaessigung: g.steuerermaessigung, lohnanteilCent: lohnTeil(g.lohnanteilCent, t.betragCent, g.betragCent) },
        bisherCent: null,
      });
      if (v.gleicherPostenId) verknuepft++;
    }
    for (const [i, x] of d.buchungen.entries()) {
      if (!gewaehlt(x)) continue;
      const b = vorschlaege.buchungen.find((y) => y.id === x.id);
      if (!b) throw new EingabeFehler({ [`buchungen.${i}.id`]: "Diese Buchung ist nicht (mehr) wählbar. Bitte die Seite neu laden." });
      const kostenart = kostenartAus(x.kostenart, `buchungen.${i}.kostenart`) ?? b.kostenart;
      if (!kostenart) throw new EingabeFehler({ [`buchungen.${i}.kostenart`]: "Bitte die Kostenart wählen." });
      const t = mieterTeil(k, buchungQuelle(b, kostenart));
      if (!t) continue;
      plan.push({
        postenId: b.gleicherPostenId,
        daten: { ...t, buchungId: b.id, steuerermaessigung: b.steuerermaessigung, lohnanteilCent: lohnTeil(b.lohnanteilCent, t.betragCent, b.betragCent) },
        bisherCent: null,
      });
      if (b.gleicherPostenId) verknuepft++;
    }
    if (plan.length === 0) throw new RegelFehler("Bitte mindestens einen Posten oder eine Buchung wählen.");
    // Ein vorhandener Posten darf nur einmal verknüpft werden.
    const doppelt = plan.map((x) => x.postenId).filter((x): x is string => !!x);
    if (new Set(doppelt).size !== doppelt.length) throw new RegelFehler("Zwei gewählte Einträge würden denselben vorhandenen Posten verknüpfen. Bitte einzeln übernehmen.");
    await wendePlanAn(tx, abrechnungId, plan);
    await rechneErgebnisNeu(tx, abrechnungId);
    await auditEintrag(tx, akteur, "kosten_uebernehmen", "Abrechnung", abrechnungId, {
      grundlagePosten: plan.filter((x) => x.daten.grundlagePostenId).length,
      buchungen: plan.map((x) => x.daten.buchungId).filter((x): x is string => !!x),
      verknuepft,
    });
    return tx.abrechnung.findUniqueOrThrow({ where: { id: abrechnungId } });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Verteilung aktualisieren, Posten mit Angaben
// ---------------------------------------------------------------------------------------------------------------

/** Rechnet alle Posten mit Herkunft oder Angaben neu (z. B. nach geänderten Zählerständen oder Hauskosten). */
export async function aktualisiereNebenkosten(akteur: Akteur, abrechnungId: string, baseVersion: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const k = await ladeNebenkostenKontext(tx, abrechnungId);
    pruefeBearbeitbar(k.a);
    await nimmVersion(tx, abrechnungId, version);
    const plan = abweichungen(k, await planeVerteilung(tx, k));
    await wendePlanAn(tx, abrechnungId, plan);
    await rechneErgebnisNeu(tx, abrechnungId);
    await auditEintrag(tx, akteur, "verteilung_aktualisieren", "Abrechnung", abrechnungId, { geaendert: plan.length });
    return { geaendert: plan.length };
  });
}

const zahl = (meldung: string) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((w, ctx) => {
      if (w === undefined || w === "") return null;
      const n = typeof w === "number" ? w : Number(w.trim().replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(n) || n < 0 || n > 1e12) {
        ctx.addIssue({ code: "custom", message: meldung });
        return z.NEVER;
      }
      return Math.round(n * 1000) / 1000;
    });

export const nebenkostenPostenSchema = z.object({
  postenId: optText(50),
  bezeichnung: z.string({ error: "Bitte eine Bezeichnung angeben." }).trim().min(1, "Bitte eine Bezeichnung angeben.").max(200),
  kostenart: z.coerce.number({ error: "Bitte eine Kostenart wählen." }).int().min(1, "Bitte eine Kostenart wählen.").max(KOSTENARTEN.length),
  umlageschluessel: z.enum(UMLAGESCHLUESSEL, { error: "Bitte einen Schlüssel wählen." }),
  gesamtbetrag: euroOpt().refine((c) => c !== null, "Bitte den Gesamtbetrag angeben."),
  anteilZaehler: zahl("Bitte eine Zahl ≥ 0 angeben."),
  anteilNenner: zahl("Bitte eine Zahl > 0 angeben."),
  /** Paket „schreiben2“: Einheit der Mengen im Anteil („m³“, „kWh“, „Einheiten“); hängt der Verbrauch an einem Zähler, gilt dessen Einheit */
  mengenEinheit: optText(20),
  aufteilung: z.union([z.enum(AUFTEILUNGEN), z.literal("")]).optional().transform((w) => (w ? w : null)),
});

/**
 * Legt einen Posten mit Angaben an oder ändert ihn (Kostenart, Schlüssel, Gesamtbetrag, Anteil, Aufteilung): Betrag der
 * Einheit = Gesamtbetrag × Anteil (ohne Anteil ganz), Teil des Mietverhältnisses nach der Aufteilung. Die Herkunft
 * bleibt; nach „Verteilung aktualisieren“ gilt wieder der Betrag der Quelle, wenn es eine gibt.
 */
export async function setzeNebenkostenPosten(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(nebenkostenPostenSchema, eingabe);
  if ((d.anteilZaehler === null) !== (d.anteilNenner === null)) throw new EingabeFehler({ anteilNenner: "Bitte Zähler und Nenner angeben oder beide leer lassen." });
  if (d.anteilNenner !== null && d.anteilNenner <= 0) throw new EingabeFehler({ anteilNenner: "Der Nenner muss größer 0 sein." });
  if (d.anteilZaehler !== null && d.anteilNenner !== null && d.anteilZaehler > d.anteilNenner) throw new EingabeFehler({ anteilZaehler: "Der Anteil kann nicht größer als das Ganze sein." });
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const k = await ladeNebenkostenKontext(tx, abrechnungId);
    pruefeBearbeitbar(k.a);
    const alt = d.postenId ? k.a.posten.find((p) => p.id === d.postenId) : null;
    if (d.postenId && !alt) throw new RegelFehler("Ein Posten gehört nicht zu dieser Abrechnung. Bitte die Seite neu laden.");
    await nimmVersion(tx, abrechnungId, version);
    const anteil = d.anteilZaehler !== null && d.anteilNenner !== null ? { zaehler: d.anteilZaehler, nenner: d.anteilNenner } : { zaehler: 1, nenner: 1 };
    const einheit = anteilCent(d.gesamtbetrag!, Math.round(anteil.zaehler * 1000), Math.round(anteil.nenner * 1000));
    const t = mieterTeil(k, {
      bezeichnung: d.bezeichnung,
      kostenart: d.kostenart,
      betragEinheitCent: einheit,
      gesamtbetragCent: d.gesamtbetrag,
      anteil,
      mengenEinheit: d.mengenEinheit,
      umlageschluessel: d.umlageschluessel,
      aufteilung: d.aufteilung as Aufteilung | null,
    });
    if (!t) throw new RegelFehler("Das Mietverhältnis liegt nicht im Abrechnungszeitraum.");
    // Paket „stichtage“: Die Begrenzung bleibt, solange die Kostenart dieselbe Regel hat; sonst entfällt sie samt Bestätigung.
    const regeln = regelnFuer(d).map((r) => r.id);
    const bis = alt?.umlagefaehigBis && regeln.length > 0 ? alt.umlagefaehigBis : null;
    const daten = {
      ...postenZuDaten(bis ? begrenze(t, k.mietzeit ?? k.zeitraum, bis) : t),
      ...(alt ? { umlagefaehigBis: bis, stichtagBestaetigt: alt.stichtagBestaetigt.filter((x) => regeln.includes(x)) } : {}),
    };
    const posten = alt
      ? await tx.abrechnungsposten.update({ where: { id: alt.id }, data: { ...daten, version: { increment: 1 } } })
      : await tx.abrechnungsposten.create({ data: { ...daten, abrechnungId, reihenfolge: await naechsteReihenfolge(tx, abrechnungId) } });
    await rechneErgebnisNeu(tx, abrechnungId);
    await auditEintrag(tx, akteur, alt ? "posten_aendern" : "posten_anlegen", "Abrechnung", abrechnungId, {
      postenId: posten.id,
      kostenart: d.kostenart,
      umlageschluessel: d.umlageschluessel,
      betragCent: posten.betragCent,
    });
    return posten;
  });
}

/** Entfernt einen Posten (wie beim Bearbeiten der Abrechnung). */
export async function entferneNebenkostenPosten(akteur: Akteur, abrechnungId: string, baseVersion: unknown, postenId: string) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const a = await tx.abrechnung.findUnique({ where: { id: abrechnungId }, select: { art: true, status: true, mietverhaeltnisId: true } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeBearbeitbar(a);
    const p = await tx.abrechnungsposten.findFirst({ where: { id: postenId, abrechnungId }, select: { id: true, bezeichnung: true, betragCent: true } });
    if (!p) throw new RegelFehler("Ein Posten gehört nicht zu dieser Abrechnung. Bitte die Seite neu laden.");
    await nimmVersion(tx, abrechnungId, version);
    await tx.abrechnungsposten.delete({ where: { id: p.id } });
    await rechneErgebnisNeu(tx, abrechnungId);
    await auditEintrag(tx, akteur, "posten_entfernen", "Abrechnung", abrechnungId, { postenId: p.id, betragCent: p.betragCent });
    return { entfernt: p.id };
  });
}
