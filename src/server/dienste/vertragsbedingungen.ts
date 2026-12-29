// Vertragsbedingungen einer Neuvermietung (Paket „bedingungen“): was vor der Übernahme schon feststehen kann. Aus ihnen und dem Angebot entstehen
// Vertragsentwurf (interessenten-schreiben.ts) und Mietvertrag (mietvertraege.ts). Regeln: src/lib/mietvertrag/bedingungen.ts.
//
// Rechte wie am Mietvertragsentwurf: ab EDITOR, nur über die Web-Oberfläche – auch lesen, denn sie können ein Konto enthalten. Leser sehen an der
// Neuvermietung nur, ob es sie gibt. Eine abgeschlossene Neuvermietung ist nur lesbar.

import type { Prisma } from "@/generated/prisma/client";
import { angabenSchema, leseAngaben, werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { ausLetztemVertrag, leseBedingungen, mitBedingungen, nurBedingungen } from "@/lib/mietvertrag/bedingungen";
import { sonstigeVorschlag } from "@/lib/mietvertrag/umlage";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { alsVertragsschluessel, leseSchluesselliste } from "@/lib/schluessel";
import { aufgeteilt, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { gruppeVorschlag } from "@/lib/neuvermietung/nebenkosten-ermittlung";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { bestandsAngaben, kontenZurWahl, WOHNUNG_AUSWAHL } from "@/server/mietvertrag/bestand";
import { ANGEBOT, sperreNeuvermietung } from "@/server/neuvermietung/angebot";
import { pruefeVersion } from "./gemeinsam";
import { holeNebenkostenErmittlung } from "./neuvermietung-ermittlung";
import { MELDUNG_ABGESCHLOSSEN, UNBEKANNT_NEUVERMIETUNG } from "./neuvermietungen";

const AUSWAHL = { id: true, version: true, wohnungId: true, abgeschlossenAm: true, vertragsbedingungen: true, ...ANGEBOT, wohnung: { select: WOHNUNG_AUSWAHL } } satisfies Prisma.NeuvermietungSelect;

async function lade(akteur: Akteur, id: string) {
  const n = await db.neuvermietung.findUnique({ where: { id }, select: AUSWAHL });
  if (!n) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
  await verlangeOrt(akteur, { wohnungId: n.wohnungId }, "aendern", UNBEKANNT_NEUVERMIETUNG);
  const sicht = await ladeSicht(akteur);
  // Ein Platzhalter als Mieter: Personen kommen erst vom Interessenten, ihr Fehlen ist hier keine Lücke.
  const bestand = await bestandsAngaben(
    db,
    sicht,
    n.wohnung,
    {
      beginn: n.freiAb,
      kaltmieteCent: n.kaltmieteCent ?? 0,
      nebenkostenVorauszahlungCent: vorauszahlungCent(n),
      heizkostenCent: aufgeteilt(n) ? n.heizkostenCent : null,
      haushaltsstromCent: n.haushaltsstromCent,
      kautionCent: n.kautionCent,
    },
    [{ name: "Interessent" }],
  );
  // Wie viele einziehen, steht erst mit dem Interessenten fest; der Platzhalter ist keine Angabe (Paket „belegung“).
  bestand.angaben.mietsache.personen = "";
  if (n.kaltmieteCent === null) {
    bestand.angaben.miete.grundmiete = "";
    bestand.angaben.kleinreparaturen.jahr = "";
  }
  return { n, sicht, ...bestand };
}

/** Bezeichnungen, die im Vertragsentwurf als „[noch offen: …]“ stünden und zu den Bedingungen gehören (nicht Vermieter, Miete, Nebenkosten). */
function offeneBedingungen(a: Angaben): string[] {
  const nicht = /Vermieter|^Grundmiete$|^Betriebskosten$|^Heizkosten$|^Straße$|^PLZ$|^Ort$/;
  const texte = setzeVertrag(werteAus(a).werte, { entwurf: true }).luecken.filter((t) => !nicht.test(t));
  const schluessel = texte.filter((t) => t.startsWith("Anzahl ") || t.startsWith("Schlüsselart "));
  return [...new Set([...texte.filter((t) => !schluessel.includes(t)), ...(schluessel.length ? ["Zahl der Schlüssel"] : [])])];
}

/** Alles für das Formular. */
export async function holeVertragsbedingungen(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const { n, sicht, angaben: vorbelegt, v, konto } = await lade(akteur, id);
  const gespeichert = leseBedingungen(n.vertragsbedingungen);
  // Erstes Öffnen: letzter von der App erzeugter Vertrag der Einheit; eine Vorgabe des Wohnobjekts zu den Schlüsseln geht ihm vor.
  const letzter = gespeichert
    ? null
    : await db.mietvertragsentwurf.findFirst({ where: { status: "ERZEUGT", mietverhaeltnis: { wohnungId: n.wohnungId } }, select: { angaben: true, erzeugtAm: true }, orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }] });
  let angaben = mitBedingungen(vorbelegt, gespeichert, { stromCent: n.haushaltsstromCent });
  const derEinheit = alsVertragsschluessel(leseSchluesselliste(n.wohnung.schluessel));
  if (letzter) {
    angaben = ausLetztemVertrag(vorbelegt, leseAngaben(letzter.angaben), n.haushaltsstromCent);
    if (n.wohnung.wohnobjekt.umlageVorgabe !== null) angaben.betriebskosten = { ...angaben.betriebskosten, schluessel: vorbelegt.betriebskosten.schluessel, jeKostenart: vorbelegt.betriebskosten.jeKostenart };
    // Paket „schluessel“: Der gepflegte Stand der Einheit ist jünger als der alte Vertrag.
    if (derEinheit.length > 0) angaben.mietsache.schluessel = derEinheit;
  }
  const ermittlung = await holeNebenkostenErmittlung(akteur, id);
  return {
    id: n.id,
    version: n.version,
    offen: n.abgeschlossenAm === null,
    wohnung: { id: n.wohnung.id, bezeichnung: n.wohnung.bezeichnung, wohnobjekt: { id: n.wohnung.wohnobjekt.id, name: n.wohnung.wohnobjekt.name } },
    angaben,
    gespeichert: gespeichert !== null,
    /** an der Einheit gepflegt; leer = nichts gepflegt */
    schluesselDerEinheit: derEinheit,
    /** woher die Vorgaben beim ersten Öffnen stammen; null = Standard der Vorlage */
    letzterVertragVom: letzter?.erzeugtAm ?? null,
    umlageVorgabe: n.wohnung.wohnobjekt.umlageVorgabe !== null,
    konten: kontenZurWahl(sicht, v, konto.gilt),
    kontoVerborgen: konto.verborgen,
    haushaltsstromCent: n.haushaltsstromCent || null,
    /** aus der letzten versendeten oder erledigten Nebenkostenabrechnung der Einheit; leer = kein Vorschlag */
    sonstige: ermittlung.abrechnung
      ? { jahr: ermittlung.abrechnung.jahr, abrechnungId: ermittlung.abrechnung.id, text: sonstigeVorschlag(ermittlung.eingabe.posten.map((p) => ({ ...p, gruppe: gruppeVorschlag(p).gruppe }))) }
      : null,
  };
}
export type VertragsbedingungenAnsicht = Awaited<ReturnType<typeof holeVertragsbedingungen>>;

/** Für „Was noch fehlt“ und die Karte an der Neuvermietung; `offen` = was im Entwurf offen bliebe. */
export async function vertragsbedingungenStand(akteur: Akteur, id: string): Promise<{ gespeichert: boolean; offen: string[]; angaben: Angaben }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const { n, angaben: vorbelegt } = await lade(akteur, id);
  const gespeichert = leseBedingungen(n.vertragsbedingungen);
  const angaben = mitBedingungen(vorbelegt, gespeichert, { stromCent: n.haushaltsstromCent });
  // Ohne Bedingungen lässt der Entwurf das Konto offen, auch wenn eines hinterlegt ist (`vertragsentwurfPdf`).
  if (!gespeichert) angaben.zahlung = { ...angaben.zahlung, iban: "", inhaber: "", bank: "" };
  return { gespeichert: gespeichert !== null, offen: offeneBedingungen(angaben), angaben };
}

/** Speichert die Bedingungen, auch unvollständig; Angaben, die nicht dazugehören, bleiben weg. */
export async function speichereVertragsbedingungen(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<{ version: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const gelesen = angabenSchema.safeParse(eingabe);
  if (!gelesen.success) {
    const feldFehler: Record<string, string> = {};
    for (const f of gelesen.error.issues) feldFehler[f.path.join(".")] ??= f.message;
    throw new EingabeFehler(feldFehler);
  }
  // Die Vorbelegung vor der Transaktion (sie stellt mehrere Abfragen zugleich); ein inzwischen geändertes Angebot zeigt die Version.
  const { angaben: vorbelegt } = await lade(akteur, id);
  return db.$transaction(async (tx) => {
    await sperreNeuvermietung(tx, id);
    const n = await tx.neuvermietung.findUnique({ where: { id }, select: { version: true, abgeschlossenAm: true } });
    if (!n) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
    if (n.abgeschlossenAm) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    if (n.version !== version) throw new KonfliktFehler();
    await tx.neuvermietung.update({ where: { id }, data: { vertragsbedingungen: nurBedingungen(gelesen.data, vorbelegt) as Prisma.InputJsonValue, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Neuvermietung", id, { felder: ["vertragsbedingungen"] });
    return { version: version + 1 };
  });
}
