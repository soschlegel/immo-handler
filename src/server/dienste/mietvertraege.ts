// Mietvertragsentwürfe am Mietverhältnis (Paket „Mietvertrag erstellen“): anlegen mit Vorbelegung aus dem
// Datenmodell, ändern (baseVersion), verwerfen, kopieren und erzeugen (PDF als Dokument der Kategorie MIETVERTRAG).
// Liste ab VIEWER (ohne Angaben); alles andere ab EDITOR und nur über die Web-Sitzung (keine Keys, keine REST/MCP).
// Ein erzeugter Entwurf ist unveränderlich.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { formatiereIban } from "@/lib/iban";
import { angabenSchema, leseAngaben, werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { leseBedingungen, mitBedingungen } from "@/lib/mietvertrag/bedingungen";
import { vertragsLuecken, type VertragsLuecke } from "@/lib/mietvertrag/luecken";
import { fehlerJeFeld, pruefeAngaben } from "@/lib/mietvertrag/pruefung";
import { stromHindernis } from "@/lib/mietvertrag/strom";
import { alsVertragsschluessel, leseSchluesselliste } from "@/lib/schluessel";
import { ortAus } from "@/lib/schreiben/brief";
import { istAlleinigerVermieter } from "@/lib/unterschrift/arten";
import type { VorbelegungsModell } from "@/lib/mietvertrag/vorbelegung";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { aufgeteilt, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { mietsacheKurz, setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { ladeSicht, verlangeOrt } from "@/server/access/sicht";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { bestandsAngaben, kontenZurWahl, kontoFuer, mietsacheVon, WOHNUNG_AUSWAHL } from "@/server/mietvertrag/bestand";
import { mietvertragAlsPdf } from "@/server/mietvertrag/pdf";
import { bereinigeDateiname, legeDateiAb, sha256 } from "@/server/speicher";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diesen Mietvertragsentwurf gibt es nicht.";
const ERZEUGT = "Dieser Vertrag ist schon erzeugt und lässt sich nicht mehr ändern. Bitte als neuen Entwurf kopieren.";
/** Paket „vertrag“: Neu erzeugen, obwohl es am Mietverhältnis schon einen unterschriebenen Vertrag gibt, nur nach Rückfrage. */
export const MELDUNG_SCHON_UNTERSCHRIEBEN =
  "Für dieses Mietverhältnis gibt es schon einen unterschriebenen Mietvertrag. Ein neu erzeugter Vertrag ersetzt ihn nicht von selbst und gilt erst, wenn er erneut unterschrieben ist. Bitte bestätigen.";

/** Paket „vertrag“: Gibt es am Mietverhältnis ein vollständig unterschriebenes Exemplar (mit Dokument)? */
async function hatUnterschriebenenVertrag(client: Tx | typeof db, mietverhaeltnisId: string): Promise<boolean> {
  const n = await client.vertragsunterschrift.count({
    where: { mietverhaeltnisId, art: "VERTRAG", dokumentId: { not: null }, vermieterUnterschrieben: true, mieterUnterschrieben: true },
  });
  return n > 0;
}

/** Eingeschränkte Sicht (Paket „zugang“): Entwürfe folgen dem Ort ihres Mietverhältnisses. */
async function verlangeEntwurfOrt(akteur: Akteur, id: string, recht: "lesen" | "aendern") {
  const e = await db.mietvertragsentwurf.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, e, recht, UNBEKANNT);
}

/** Ab EDITOR und nur über die Web-Oberfläche. */
function verlangeBearbeiten(akteur: Akteur): void {
  if (!darfSchreiben(akteur)) throw new VerbotenFehler("Mietverträge erstellen ist erst ab der Rolle Bearbeiter erlaubt.");
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Mietverträge lassen sich nur über die Web-Oberfläche erstellen.");
}

const MV_AUSWAHL = {
  id: true,
  beginn: true,
  kaltmieteCent: true,
  nebenkostenVorauszahlungCent: true,
  kautionCent: true,
  // Paket „belegung“: Vorschlag für „Personen bei Einzug“
  personen: true,
  // Paket „mietkonto“: der Vertrag gilt ab Mietbeginn – Vorbelegung aus der ersten Mietstufe, nicht der heutigen.
  mietstufen: { select: { kaltmieteCent: true, nebenkostenVorauszahlungCent: true }, orderBy: { gueltigAb: "asc" }, take: 1 },
  mieter: { select: { name: true, geburtsdatum: true, bisherigeAnschrift: true, email: true, telefon: true }, orderBy: MIETER_REIHENFOLGE },
  wohnung: { select: WOHNUNG_AUSWAHL },
} as const satisfies Prisma.MietverhaeltnisSelect;

type MvZeile = Prisma.MietverhaeltnisGetPayload<{ select: typeof MV_AUSWAHL }>;

export interface HaushaltsstromHinweis {
  cent: number;
  /** false: Die Vorauszahlung wurde seit dem Angebot geändert; ob der Strom darin steckt, ist unbekannt und nichts wird abgezogen. */
  abgezogen: boolean;
}
/**
 * Paket „bedingungen“: Haushaltsstrom steht nie still im Vertrag; vor dem Erzeugen muss der Hinweis gesehen sein. Regelt der Vertrag den Strom selbst
 * (Schalter aus Paket „hausstrom“), entfällt die Bestätigung.
 */
export const MELDUNG_HAUSHALTSSTROM = "Im Angebot der Neuvermietung steht Haushaltsstrom, für den der Vertrag keine Regelung enthält. Bitte den Hinweis dazu lesen und erneut bestätigen.";

/** Vorbelegung aus Bestand, Angebot und Vertragsbedingungen der Neuvermietung, aus der das Mietverhältnis entstand (falls es eine gab). */
async function vorbelegungFuer(client: Tx | typeof db, sicht: Parameters<typeof bestandsAngaben>[1], mv: MvZeile) {
  const miete = { ...mv, ...(mv.mietstufen[0] ?? {}) };
  const nv = await client.neuvermietung.findFirst({
    where: { mietverhaeltnisId: mv.id },
    select: { id: true, kalteNebenkostenCent: true, heizkostenCent: true, haushaltsstromCent: true, vertragsbedingungen: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
  });
  // Paket „neuvermietung“: Gilt noch die Vorauszahlung aus dem Angebot, bleibt ihre Aufteilung wie im Mietangebot und im Entwurf davor.
  const wieAngebot = nv !== null && vorauszahlungCent(nv) === miete.nebenkostenVorauszahlungCent;
  const haushaltsstrom: HaushaltsstromHinweis | null = nv?.haushaltsstromCent ? { cent: nv.haushaltsstromCent, abgezogen: wieAngebot } : null;
  const bestand = await bestandsAngaben(
    client,
    sicht,
    mv.wohnung,
    { ...miete, heizkostenCent: nv && wieAngebot && aufgeteilt(nv) ? nv.heizkostenCent : null, haushaltsstromCent: haushaltsstrom?.abgezogen ? haushaltsstrom.cent : null },
    mv.mieter.map((m) => ({ name: m.name, geburtsdatum: datumZuEingabe(m.geburtsdatum), anschrift: m.bisherigeAnschrift ?? "", email: m.email, telefon: m.telefon })),
  );
  const bedingungen = leseBedingungen(nv?.vertragsbedingungen);
  return { ...bestand, angaben: mitBedingungen(bestand.angaben, bedingungen, { beginnFest: true, stromCent: haushaltsstrom?.abgezogen ? haushaltsstrom.cent : null }), neuvermietungId: bedingungen && nv ? nv.id : null, haushaltsstrom };
}

/**
 * Was zum Erzeugen des Mietvertrags noch fehlt (Paket „gefuehrt“): am jüngsten Entwurf, sonst an der Vorbelegung, mit der ein neuer begänne. Dieselbe
 * Prüfung wie beim Erzeugen.
 */
export async function fehlendeVertragsangaben(akteur: Akteur, mietverhaeltnisId: string): Promise<VertragsLuecke[]> {
  verlangeBearbeiten(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", "Dieses Mietverhältnis gibt es nicht.");
  const entwurf = await db.mietvertragsentwurf.findFirst({ where: { mietverhaeltnisId, status: "ENTWURF" }, select: { angaben: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] });
  if (entwurf) return vertragsLuecken(leseAngaben(entwurf.angaben), heute());
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mietverhaeltnisId }, select: MV_AUSWAHL });
  if (mv.wohnung.art === "STELLPLATZ") return [];
  return vertragsLuecken((await vorbelegungFuer(db, await ladeSicht(akteur), mv)).angaben, heute());
}

/** Entwürfe und erzeugte Verträge eines Mietverhältnisses, neueste zuerst (ohne Angaben). */
export async function listeMietvertraege(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  return db.mietvertragsentwurf.findMany({
    where: { mietverhaeltnisId },
    select: {
      id: true,
      status: true,
      vorlageVersion: true,
      erzeugtAm: true,
      erstelltAm: true,
      geaendertAm: true,
      dokument: { select: { id: true, titel: true, mitUnterschriftsbild: true } },
      // Paket „vertrag“: Zustand (unterschrieben) je erzeugtem Vertrag
      unterschriften: { where: { art: "VERTRAG" }, select: { dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true, unterschriebenAm: true } },
    },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
  });
}

/**
 * Entwurf mit Angaben, Mietverhältnis und ob Vermieter-Angaben vorhanden sind (für das Formular).
 * Gespeicherte Angaben werden unverändert geliefert, auch für eingeschränkte Personen (Paket „sicher“, Entscheidung
 * des Agenten): Ein Entwurf ist Vertragsinhalt dieses Mietverhältnisses, den nur bearbeiten darf, wer dort
 * Änderungsrecht hat; der erzeugte Vertrag liegt mit denselben Angaben ohnehin als Dokument dort. Würde die Anzeige
 * Felder leeren, löschte das nächste Speichern die Bankverbindung im Entwurf. Neu vorbelegt wird für sie nur, was
 * ihr zusteht (`nurErlaubteVermieterAngaben`).
 */
export async function holeMietvertragsentwurf(akteur: Akteur, id: string) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  const e = await db.mietvertragsentwurf.findUnique({
    where: { id },
    include: {
      dokument: { select: { id: true, titel: true, mitUnterschriftsbild: true } },
      mietverhaeltnis: { select: MV_AUSWAHL },
    },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  const vermieter = await vermieterDerEinheit(db, e.mietverhaeltnis.wohnung.id);
  const sicht = await ladeSicht(akteur);
  const { gilt, verborgen } = await kontoFuer(db, sicht, e.mietverhaeltnis.wohnung, vermieter);
  const konten = kontenZurWahl(sicht, vermieter, gilt);
  const neu = e.status === "ENTWURF" && e.mietverhaeltnis.wohnung.art !== "STELLPLATZ" ? await vorbelegungFuer(db, sicht, e.mietverhaeltnis) : null;
  return {
    ...e,
    angaben: leseAngaben(e.angaben),
    vermieterVorhanden: vermieter.quelle !== "keine",
    vermieterQuelle: vermieter.quelle,
    konten,
    /** Es gilt ein Konto, das diese Person nicht sehen darf (Hinweis im Formular) */
    kontoVerborgen: verborgen,
    /** heutige Anschrift der Mietsache: Hinweis, wenn ein (älterer) Entwurf davon abweicht */
    mietsacheHeute: mietsacheVon(e.mietverhaeltnis.wohnung),
    /** Paket „bedingungen“: Angaben, wie sie nach den Vertragsbedingungen der Neuvermietung stünden (Hinweis auf Abweichungen); null = keine */
    bedingungen: neu?.neuvermietungId ? { neuvermietungId: neu.neuvermietungId, angaben: neu.angaben } : null,
    haushaltsstrom: neu?.haushaltsstrom ?? null,
    /** Paket „vertragrest“: an der Einheit gepflegte Schlüssel zum Übernehmen in den Entwurf; leer = nichts gepflegt */
    schluesselDerEinheit: alsVertragsschluessel(leseSchluesselliste(e.mietverhaeltnis.wohnung.schluessel)),
  };
}

/**
 * Vertragsentwurf ohne Mietverhältnis als PDF (Paket „neuvermietung“, für interessenten-schreiben.ts): dieselbe Vorbelegung und dieselbe Vorlage
 * wie der eigentliche Entwurf, aber nichts davon wird gespeichert. Ohne Vertragsbedingungen bleibt das Konto des Vermieters offen; mit ihnen
 * (Paket „bedingungen“) steht darin, was sie vorsehen.
 */
export async function vertragsentwurfPdf(akteur: Akteur, wohnungId: string, miete: VorbelegungsModell["mietverhaeltnis"], mieter: VorbelegungsModell["mieter"], vertragsbedingungen: unknown = null): Promise<Buffer> {
  verlangeBearbeiten(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  const w = await db.wohnung.findUniqueOrThrow({ where: { id: wohnungId }, select: WOHNUNG_AUSWAHL });
  const bedingungen = leseBedingungen(vertragsbedingungen);
  const angaben = mitBedingungen((await bestandsAngaben(db, await ladeSicht(akteur), w, miete, mieter)).angaben, bedingungen, { stromCent: miete.haushaltsstromCent });
  const hindernis = stromHindernis(angaben);
  if (hindernis) throw new RegelFehler(hindernis.text);
  if (!bedingungen) angaben.zahlung = { ...angaben.zahlung, iban: "", inhaber: "", bank: "" };
  const { werte } = werteAus(angaben);
  return mietvertragAlsPdf(setzeVertrag(werte, { entwurf: true }), { mietsache: mietsacheKurz(werte), entwurf: true });
}

/** Legt einen Entwurf an, vorbelegt aus Vermieter-Angaben, Wohnobjekt, Wohnung, Mietverhältnis und Mietern. */
export async function legeMietvertragsentwurfAn(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeBearbeiten(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", "Dieses Mietverhältnis gibt es nicht.");
  const sicht = await ladeSicht(akteur);
  return db.$transaction(async (tx) => {
    const mv = await tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: MV_AUSWAHL });
    if (!mv) throw new NichtGefundenFehler("Dieses Mietverhältnis gibt es nicht.");
    const { angaben, v, konto, neuvermietungId } = await vorbelegungFuer(tx, sicht, mv);
    const e = await tx.mietvertragsentwurf.create({
      data: { mietverhaeltnisId, angaben: angaben as Prisma.InputJsonValue, vorlageVersion: VORLAGE.version },
      select: { id: true, version: true },
    });
    await auditEintrag(tx, akteur, "anlegen", "Mietvertragsentwurf", e.id, { mietverhaeltnisId, vermieterAngaben: v.quelle !== "keine", vermieterQuelle: v.quelle, vermieterAnzahl: v.vermieter.length, kontoVorbelegt: konto.gilt !== null, ausBedingungen: neuvermietungId !== null });
    return e;
  });
}

/** Liest die Angaben aus einer Eingabe (Objekt oder JSON-Text im Feld `angaben`). */
function leseEingabe(eingabe: unknown): Angaben {
  let roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>).angaben : undefined;
  if (typeof roh === "string") {
    try {
      roh = JSON.parse(roh);
    } catch {
      throw new EingabeFehler({}, "Die Angaben ließen sich nicht lesen. Bitte die Seite neu laden.");
    }
  }
  const ergebnis = angabenSchema.safeParse(roh ?? {});
  if (!ergebnis.success) {
    const feldFehler: Record<string, string> = {};
    for (const f of ergebnis.error.issues) feldFehler[f.path.join(".")] ??= f.message;
    throw new EingabeFehler(feldFehler);
  }
  return ergebnis.data;
}

/** Lädt einen Entwurf zum Ändern und prüft, dass er noch nicht erzeugt ist. */
async function entwurfZumAendern(tx: Tx, id: string) {
  const e = await tx.mietvertragsentwurf.findUnique({ where: { id }, select: { status: true, mietverhaeltnisId: true, version: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  if (e.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
  return e;
}

/** Speichert die Angaben (auch unvollständig); Formatfehler bleiben bis zum Erzeugen erlaubt. */
export async function aendereMietvertragsentwurf(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  const version = pruefeVersion(baseVersion);
  const angaben = leseEingabe(eingabe);
  return db.$transaction(async (tx) => {
    await entwurfZumAendern(tx, id);
    const { count } = await tx.mietvertragsentwurf.updateMany({
      where: { id, version, status: "ENTWURF" },
      data: { angaben: angaben as Prisma.InputJsonValue, vorlageVersion: VORLAGE.version, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietvertragsentwurf.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Mietvertragsentwurf", id);
    return { id, version: version + 1 };
  });
}

/** Verwirft einen noch nicht erzeugten Entwurf. */
export async function verwerfeMietvertragsentwurf(akteur: Akteur, id: string) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  return db.$transaction(async (tx) => {
    const e = await entwurfZumAendern(tx, id);
    await tx.mietvertragsentwurf.delete({ where: { id } });
    await auditEintrag(tx, akteur, "verwerfen", "Mietvertragsentwurf", id, { mietverhaeltnisId: e.mietverhaeltnisId });
    return { mietverhaeltnisId: e.mietverhaeltnisId };
  });
}

/**
 * Kopiert einen Entwurf oder erzeugten Vertrag als neuen Entwurf (aktuelle Vorlage). Paket „kuendigung“ (Entscheidung des
 * Eigentümers): Die Anschrift der Mietsache und das Konto kommen neu aus dem Bestand (`mietsacheVon`, `kontoFuer`), alles
 * Übrige bleibt wie im Original. Ist für die Einheit gar kein Konto hinterlegt, bleibt das von Hand eingetragene stehen;
 * gilt eines, das diese Person nicht sehen darf, bleibt das Feld leer (Hinweis im Formular, wie beim neuen Entwurf).
 */
export async function kopiereMietvertragsentwurf(akteur: Akteur, id: string) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  const sicht = await ladeSicht(akteur);
  return db.$transaction(async (tx) => {
    const alt = await tx.mietvertragsentwurf.findUnique({ where: { id }, select: { mietverhaeltnisId: true, angaben: true, mietverhaeltnis: { select: MV_AUSWAHL } } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    const { wohnung } = alt.mietverhaeltnis;
    const { gilt, verborgen } = await kontoFuer(tx, sicht, wohnung, await vermieterDerEinheit(tx, wohnung.id));
    const angaben = leseAngaben(alt.angaben);
    angaben.mietsache = { ...angaben.mietsache, ...mietsacheVon(wohnung) };
    if (gilt) angaben.zahlung = { ...angaben.zahlung, iban: formatiereIban(gilt.iban), inhaber: gilt.inhaber, bank: gilt.bank };
    else if (verborgen) angaben.zahlung = { ...angaben.zahlung, iban: "", inhaber: "", bank: "" };
    const e = await tx.mietvertragsentwurf.create({
      data: {
        mietverhaeltnisId: alt.mietverhaeltnisId,
        angaben: angaben as Prisma.InputJsonValue,
        vorlageVersion: VORLAGE.version,
      },
      select: { id: true, version: true },
    });
    await auditEintrag(tx, akteur, "kopieren", "Mietvertragsentwurf", e.id, { von: id, mietverhaeltnisId: alt.mietverhaeltnisId });
    return e;
  });
}

/**
 * Erzeugt den Vertrag: prüft die Angaben vollständig, setzt den Text, erzeugt das PDF, legt es als Dokument der
 * Kategorie MIETVERTRAG am Mietverhältnis ab, verknüpft und sperrt den Entwurf – Dokument, Entwurf und AuditLog
 * in einer Transaktion. `einsetzer` (Paket „vertragpdf“, nur aus der Server Action): Unterschriftsbild des Vermieters; ob es in diesen Vertrag
 * darf, entscheidet src/lib/unterschrift/arten.ts.
 */
export async function erzeugeMietvertrag(
  akteur: Akteur,
  id: string,
  baseVersion: unknown,
  optionen: { trotzUnterschrift?: boolean; /** im Hinweis gezeigter Haushaltsstrom */ haushaltsstromCent?: number | null } = {},
  einsetzer?: UnterschriftEinsetzer,
) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  const version = pruefeVersion(baseVersion);
  const e = await db.mietvertragsentwurf.findUnique({ where: { id }, select: { status: true, version: true, angaben: true, mietverhaeltnisId: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  if (e.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
  if (e.version !== version) throw new KonfliktFehler();
  if (!optionen.trotzUnterschrift && (await hatUnterschriebenenVertrag(db, e.mietverhaeltnisId))) throw new RegelFehler(MELDUNG_SCHON_UNTERSCHRIEBEN);

  const mv = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: e.mietverhaeltnisId }, select: MV_AUSWAHL });
  const angaben = leseAngaben(e.angaben);
  const strom = angaben.strom.aktiv || mv.wohnung.art === "STELLPLATZ" ? null : (await vorbelegungFuer(db, await ladeSicht(akteur), mv)).haushaltsstrom;
  if (strom && optionen.haushaltsstromCent !== strom.cent) throw new RegelFehler(MELDUNG_HAUSHALTSSTROM);

  const stichtag = heute();
  const gelesen = werteAus(angaben);
  const fehler = fehlerJeFeld(pruefeAngaben(gelesen, { heute: stichtag, vollstaendig: true }));
  if (Object.keys(fehler).length > 0) {
    throw new EingabeFehler(fehler, "Der Vertrag lässt sich noch nicht erzeugen. Bitte die markierten Angaben ergänzen oder korrigieren.");
  }
  const vertrag = setzeVertrag(gelesen.werte);
  if (vertrag.luecken.length > 0) throw new RegelFehler(`Es fehlen noch Angaben: ${vertrag.luecken.join(", ")}.`);

  const kurz = mietsacheKurz(gelesen.werte);
  const datum = gelesen.werte.abschlussDatum ?? stichtag;
  // Die Parteien im Vertrag sind frei änderbar: Weichen sie vom Eigentümer der Einheit ab, gibt es keinen, dessen Bild passt.
  const vermieter = einsetzer ? (await vermieterDerEinheit(db, mv.wohnung.id)).vermieter.filter((v, _, alle) => alle.length > 1 || istAlleinigerVermieter(angaben, v)) : [];
  const bild = await einsetzer?.lade("MIETVERTRAG", vermieter, gelesen.werte);
  const ort = angaben.abschluss.ort.trim() || ortAus(angaben.vermieter.anschrift);
  const pdf = await mietvertragAlsPdf(vertrag, { mietsache: kurz, unterschrift: bild && { bild: bild.bild, ortDatum: [ort, formatiereDatum(datum)].filter(Boolean).join(", ") } });
  const hash = sha256(pdf);
  const mieter = gelesen.werte.mieter.map((m) => m.name).join(", ");
  const titel = `Mietvertrag ${mieter} – ${gelesen.werte.angaben.mietsache.bezeichnung.trim()}`.slice(0, 200);
  const dateiname = bereinigeDateiname(`Mietvertrag ${gelesen.werte.angaben.mietsache.bezeichnung.trim()} ${datumZuEingabe(datum)}.pdf`.replace(/[\\/:*?<>|]/g, "-"));
  const neu = pruefeNeuesDokument({ titel, kategorie: "MIETVERTRAG", datum: datumZuEingabe(datum), mietverhaeltnisId: e.mietverhaeltnisId });

  try {
    return await db.$transaction(async (tx) => {
      const { count } = await tx.mietvertragsentwurf.updateMany({
        where: { id, version, status: "ENTWURF" },
        data: { status: "ERZEUGT", erzeugtAm: new Date(), vorlageVersion: VORLAGE.version, version: { increment: 1 } },
      });
      if (count === 0) {
        const jetzt = await tx.mietvertragsentwurf.findUnique({ where: { id }, select: { status: true } });
        if (!jetzt) throw new NichtGefundenFehler(UNBEKANNT);
        if (jetzt.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
        throw new KonfliktFehler();
      }
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(
        tx,
        akteur,
        neu,
        { hash, dateiname, mimeTyp: "application/pdf", groesse: pdf.length },
        { herkunft: `Mietvertragsentwurf:${id}` },
      );
      await tx.mietvertragsentwurf.update({ where: { id }, data: { dokumentId: dok.id } });
      await auditEintrag(tx, akteur, "erzeugen", "Mietvertragsentwurf", id, {
        dokumentId: dok.id,
        vorlage: VORLAGE.version,
        paragraphen: vertrag.paragraphen.length,
        ...bild?.vermerk,
      });
      await bild?.halteFest(tx, { dokumentId: dok.id });
      return { dokumentId: dok.id, mietverhaeltnisId: e.mietverhaeltnisId };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
