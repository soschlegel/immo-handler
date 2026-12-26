// Mietvertragsentwürfe am Mietverhältnis (Paket „Mietvertrag erstellen“): anlegen mit Vorbelegung aus dem
// Datenmodell, ändern (baseVersion), verwerfen, kopieren und erzeugen (PDF als Dokument der Kategorie MIETVERTRAG).
// Liste ab VIEWER (ohne Angaben); alles andere ab EDITOR und nur über die Web-Sitzung (keine Keys, keine REST/MCP).
// Ein erzeugter Entwurf ist unveränderlich.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, heute } from "@/lib/datum";
import { formatiereIban } from "@/lib/iban";
import { angabenSchema, leseAngaben, werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { geltendeBank } from "@/lib/schreiben/bankverbindung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { fehlerJeFeld, pruefeAngaben } from "@/lib/mietvertrag/pruefung";
import { vorbelegung, type VorbelegungsModell } from "@/lib/mietvertrag/vorbelegung";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { aufgeteilt, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { mietsacheKurz, setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { handeltFuer, ladeSicht, verlangeOrt, type Sicht } from "@/server/access/sicht";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit, type VermieterDerEinheit } from "@/server/eigentum/wirksam";
import { mietvertragAlsPdf } from "@/server/mietvertrag/pdf";
import { ladeOrtsBank } from "@/server/schreiben/bank";
import { bereinigeDateiname, legeDateiAb, sha256 } from "@/server/speicher";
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

const WOHNUNG_AUSWAHL = {
  id: true,
  art: true,
  bezeichnung: true,
  lage: true,
  wohnflaecheQm: true,
  zimmer: true,
  grundstuecksflaecheQm: true,
  wegNummer: true,
  miteigentumsanteil: true,
  anschriftStrasse: true,
  anschriftZusatz: true,
  wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } },
} as const satisfies Prisma.WohnungSelect;

const MV_AUSWAHL = {
  id: true,
  beginn: true,
  kaltmieteCent: true,
  nebenkostenVorauszahlungCent: true,
  kautionCent: true,
  // Paket „mietkonto“: der Vertrag gilt ab Mietbeginn – Vorbelegung aus der ersten Mietstufe, nicht der heutigen.
  mietstufen: { select: { kaltmieteCent: true, nebenkostenVorauszahlungCent: true }, orderBy: { gueltigAb: "asc" }, take: 1 },
  mieter: { select: { name: true, geburtsdatum: true, bisherigeAnschrift: true }, orderBy: { erstelltAm: "asc" } },
  wohnung: { select: WOHNUNG_AUSWAHL },
} as const satisfies Prisma.MietverhaeltnisSelect;

/** Vermieter der Einheit: wirksame Eigentümer, sonst der Betreiber (Paket „eigentuemer“). */
async function vermieterFuer(tx: Tx | typeof db, wohnungId: string) {
  return vermieterDerEinheit(tx, wohnungId);
}

/**
 * Eingeschränkte Sicht (Paket „sicher“): Von Eigentümern, für die die Person nicht handelt, übernimmt die Vorbelegung
 * nur Name und Anschrift (der Vertragskopf braucht sie); Vertreter, E-Mail, Telefon und Bankverbindung bleiben leer.
 * Uneingeschränkt und beim Betreiber unverändert (wie die Konten zur Wahl in `holeMietvertragsentwurf`).
 */
function nurErlaubteVermieterAngaben<T extends { id: string; name: string; anschrift: string }>(sicht: Sicht, quelle: string, vermieter: T[]): T[] {
  if (quelle !== "eigentuemer") return vermieter;
  return vermieter.map((v) =>
    handeltFuer(sicht, v.id)
      ? v
      : { ...v, vertretenDurch: null, email: null, telefon: null, iban: null, kontoinhaber: null, bank: null },
  );
}

/** Anschrift der Mietsache wie in allen Schreiben (Paket „nacharbeit3“): Straße und Zusatz der Einheit, PLZ und Ort vom Wohnobjekt. */
function mietsacheVon(w: Prisma.MietverhaeltnisGetPayload<{ select: typeof MV_AUSWAHL }>["wohnung"]) {
  const a = mietsacheAnschrift(w, w.wohnobjekt);
  return { ...a, strasse: a.strasse.slice(0, 200) };
}

interface Kontowahl {
  /** Konto für die Miete laut `geltendeBank`; null = keins hinterlegt oder nicht sichtbar */
  gilt: { herkunft: string; iban: string; inhaber: string; bank: string } | null;
  /** Es gilt ein Konto, das diese Person nicht sehen darf. */
  verborgen: boolean;
}

/**
 * Konto für die Miete (Paket „nacharbeit3“): dieselbe Regel wie in allen Schreiben (`geltendeBank`: Einheit → Wohnobjekt →
 * Vermieter; der Betreiber nur, wenn kein Eigentümer zugeordnet ist). Sicht wie an der Karte „Konto für Mietzahlungen“ bzw.
 * am Eigentümer. Fehlt am Ort der Kontoinhaber, bleibt er leer (Pflichtfeld im Vertrag) – die App rät ihn nicht.
 */
async function kontoFuer(client: Tx | typeof db, sicht: Sicht, w: { id: string; bezeichnung: string; wohnobjekt: { name: string } }, v: VermieterDerEinheit): Promise<Kontowahl> {
  const g = geltendeBank(await ladeOrtsBank(client, w.id), v.vermieter);
  if (!g) return { gilt: null, verborgen: false };
  const angaben = { iban: g.iban, bank: g.bank ?? "" };
  if (g.quelle === "vermieter") {
    const geber = v.vermieter.find((x) => x.iban)!;
    if (v.quelle === "eigentuemer" && !handeltFuer(sicht, geber.id)) return { gilt: null, verborgen: true };
    return { gilt: { ...angaben, herkunft: geber.name, inhaber: g.kontoinhaber ?? geber.name }, verborgen: false };
  }
  if (sicht.bereich && !v.vermieter.some((x) => x.id && handeltFuer(sicht, x.id))) return { gilt: null, verborgen: true };
  const herkunft = g.quelle === "einheit" ? `Einheit ${w.bezeichnung}` : `Wohnobjekt ${w.wohnobjekt.name}`;
  return { gilt: { ...angaben, herkunft, inhaber: g.kontoinhaber ?? "" }, verborgen: false };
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
      dokument: { select: { id: true, titel: true } },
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
      dokument: { select: { id: true, titel: true } },
      mietverhaeltnis: { select: MV_AUSWAHL },
    },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  const vermieter = await vermieterFuer(db, e.mietverhaeltnis.wohnung.id);
  // Konten zur Wahl im Formular: zuerst das geltende (Einheit, Wohnobjekt oder Vermieter), dann die übrigen Vermieter mit IBAN.
  // Eingeschränkte Sicht: Bankverbindungen nur der Eigentümer, für die die Person handelt.
  const sicht = await ladeSicht(akteur);
  const { gilt, verborgen } = await kontoFuer(db, sicht, e.mietverhaeltnis.wohnung, vermieter);
  const konten = [
    ...(gilt ? [{ name: gilt.herkunft, iban: formatiereIban(gilt.iban), inhaber: gilt.inhaber, bank: gilt.bank, gilt: true }] : []),
    ...vermieter.vermieter
      .filter((v) => v.iban && v.iban !== gilt?.iban && (vermieter.quelle !== "eigentuemer" || handeltFuer(sicht, v.id)))
      .map((v) => ({ name: v.name, iban: formatiereIban(v.iban as string), inhaber: v.kontoinhaber ?? v.name, bank: v.bank ?? "", gilt: false })),
  ];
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
  };
}

/** Paket „Häuser“: Der Mustertext ist ein Wohnraummietvertrag. */
export const MELDUNG_STELLPLATZ =
  "Der Mustertext der App ist ein Wohnraummietvertrag und passt nicht für einen Stellplatz oder eine Garage. Bitte einen eigenen Vertrag als Dokument ablegen.";

/** Angaben eines Vertrags aus dem Bestand: Vermieter, Konto und Mietsache der Einheit, dazu Miete und Mieter vom Aufrufer (Rechte prüft er vorher). */
async function bestandsAngaben(
  client: Tx | typeof db,
  sicht: Sicht,
  w: Prisma.WohnungGetPayload<{ select: typeof WOHNUNG_AUSWAHL }>,
  miete: VorbelegungsModell["mietverhaeltnis"],
  mieter: VorbelegungsModell["mieter"],
) {
  if (w.art === "STELLPLATZ") throw new RegelFehler(MELDUNG_STELLPLATZ);
  const v = await vermieterFuer(client, w.id);
  const konto = await kontoFuer(client, sicht, w, v);
  const angaben = vorbelegung({
    vermieter: nurErlaubteVermieterAngaben(sicht, v.quelle, v.vermieter),
    mietsache: mietsacheVon(w),
    konto: konto.gilt ?? { iban: "", inhaber: konto.verborgen ? "" : (v.vermieter[0]?.name ?? ""), bank: "" },
    wohnung: {
      art: w.art,
      bezeichnung: w.bezeichnung,
      lage: w.lage,
      wohnflaecheQm: w.wohnflaecheQm?.toString() ?? null,
      zimmer: w.zimmer?.toString() ?? null,
      grundstuecksflaecheQm: w.grundstuecksflaecheQm?.toString() ?? null,
      wegNummer: w.wegNummer,
      miteigentumsanteil: w.miteigentumsanteil,
    },
    mietverhaeltnis: miete,
    mieter,
  });
  return { angaben, v, konto };
}

/**
 * Vertragsentwurf ohne Mietverhältnis als PDF (Paket „neuvermietung“, für interessenten-schreiben.ts): dieselbe Vorbelegung und dieselbe Vorlage
 * wie der eigentliche Entwurf, aber nichts davon wird gespeichert. Das Konto des Vermieters bleibt offen: Vor dem Vertrag braucht es niemand.
 */
export async function vertragsentwurfPdf(akteur: Akteur, wohnungId: string, miete: VorbelegungsModell["mietverhaeltnis"], mieter: VorbelegungsModell["mieter"]): Promise<Buffer> {
  verlangeBearbeiten(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  const w = await db.wohnung.findUniqueOrThrow({ where: { id: wohnungId }, select: WOHNUNG_AUSWAHL });
  const { angaben } = await bestandsAngaben(db, await ladeSicht(akteur), w, miete, mieter);
  angaben.zahlung = { ...angaben.zahlung, iban: "", inhaber: "", bank: "" };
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
    const miete = { ...mv, ...(mv.mietstufen[0] ?? {}) };
    // Paket „neuvermietung“: Gilt noch die Vorauszahlung aus dem Angebot, bleibt ihre Aufteilung wie im Mietangebot und im Entwurf davor.
    const nv = await tx.neuvermietung.findFirst({ where: { mietverhaeltnisId }, select: { kalteNebenkostenCent: true, heizkostenCent: true, haushaltsstromCent: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] });
    const heizkostenCent = nv && aufgeteilt(nv) && vorauszahlungCent(nv) === miete.nebenkostenVorauszahlungCent ? nv.heizkostenCent : null;
    const { angaben, v, konto } = await bestandsAngaben(
      tx,
      sicht,
      mv.wohnung,
      { ...miete, heizkostenCent },
      mv.mieter.map((m) => ({ name: m.name, geburtsdatum: datumZuEingabe(m.geburtsdatum), anschrift: m.bisherigeAnschrift ?? "" })),
    );
    const e = await tx.mietvertragsentwurf.create({
      data: { mietverhaeltnisId, angaben: angaben as Prisma.InputJsonValue, vorlageVersion: VORLAGE.version },
      select: { id: true, version: true },
    });
    await auditEintrag(tx, akteur, "anlegen", "Mietvertragsentwurf", e.id, { mietverhaeltnisId, vermieterAngaben: v.quelle !== "keine", vermieterQuelle: v.quelle, vermieterAnzahl: v.vermieter.length, kontoVorbelegt: konto.gilt !== null });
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
    const { gilt, verborgen } = await kontoFuer(tx, sicht, wohnung, await vermieterFuer(tx, wohnung.id));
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
 * in einer Transaktion.
 */
export async function erzeugeMietvertrag(akteur: Akteur, id: string, baseVersion: unknown, optionen: { trotzUnterschrift?: boolean } = {}) {
  verlangeBearbeiten(akteur);
  await verlangeEntwurfOrt(akteur, id, "aendern");
  const version = pruefeVersion(baseVersion);
  const e = await db.mietvertragsentwurf.findUnique({ where: { id }, select: { status: true, version: true, angaben: true, mietverhaeltnisId: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  if (e.status !== "ENTWURF") throw new RegelFehler(ERZEUGT);
  if (e.version !== version) throw new KonfliktFehler();
  if (!optionen.trotzUnterschrift && (await hatUnterschriebenenVertrag(db, e.mietverhaeltnisId))) throw new RegelFehler(MELDUNG_SCHON_UNTERSCHRIEBEN);

  const stichtag = heute();
  const gelesen = werteAus(leseAngaben(e.angaben));
  const fehler = fehlerJeFeld(pruefeAngaben(gelesen, { heute: stichtag, vollstaendig: true }));
  if (Object.keys(fehler).length > 0) {
    throw new EingabeFehler(fehler, "Der Vertrag lässt sich noch nicht erzeugen. Bitte die markierten Angaben ergänzen oder korrigieren.");
  }
  const vertrag = setzeVertrag(gelesen.werte);
  if (vertrag.luecken.length > 0) throw new RegelFehler(`Es fehlen noch Angaben: ${vertrag.luecken.join(", ")}.`);

  const kurz = mietsacheKurz(gelesen.werte);
  const pdf = await mietvertragAlsPdf(vertrag, { mietsache: kurz });
  const hash = sha256(pdf);
  const datum = gelesen.werte.abschlussDatum ?? stichtag;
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
      });
      return { dokumentId: dok.id, mietverhaeltnisId: e.mietverhaeltnisId };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
