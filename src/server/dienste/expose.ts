// Exposé einer Einheit für die Neuvermietung (Paket „Exposé“). Fotos und Grundriss sind Dokumente an der Einheit
// (Kategorien FOTO und GRUNDRISS) – gleiche Ablage, Upload-Prüfungen, Auslieferung und Upload-Wege für Assistenten wie
// alle Dokumente; der Datensatz `Expose` hält die Angaben fürs Exposé, Reihenfolge, Titelbild und gewählten Grundriss.
// Rechte wie Stammdaten: Lesen ab VIEWER, Ändern ab EDITOR (auch per Schreib-Key), Fotos entfernen als Unterangabe
// (ab EDITOR über die Web-Sitzung), das PDF erzeugen nur ein Mensch über die Web-Sitzung (ab EDITOR). Mieter nie.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import {
  brauchtEnergieausweis,
  energieausweisOrt,
  exposeDateiname,
  fehlendePflichtangaben,
  MAX_FOTOS,
  ordneFotos,
  titelbildVon,
} from "@/lib/expose";
import { EINHEIT_ART_TEXT, istEinheitArt } from "@/lib/nutzung";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, handeltFuer, ladeSicht, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { vermieterBezeichnung } from "@/lib/eigentum";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { db, type Tx } from "@/server/db";
import { exposeAlsPdf } from "@/server/expose/pdf";
import { bildTypAmInhalt } from "@/server/bildmasse";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { titelAusDateiname } from "@/lib/dokumente/titel";
import { bereinigeDateiname, legeDateiAb, sha256 } from "@/server/speicher";
import {
  erzeugeDokument,
  legeDokumentAn,
  loescheDokumentInTx,
  pruefeNeuesDokument,
  raeumeDateiAuf,
  sperreDatei,
  type HochgeladeneDatei,
} from "./dokumente";
import { exposeSchema, type ExposeDaten } from "./expose-schemata";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { exposePdfDaten } from "./expose-pdf-daten";

const UNBEKANNT = "Diese Einheit gibt es nicht.";
export const MELDUNG_NUR_WEB = "Das Exposé erzeugt ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";

const DATEI_FELDER = { id: true, titel: true, kategorie: true, mimeTyp: true, dateiname: true, groesse: true, version: true, erstelltAm: true, sha256: true } as const;

/** Spalten der Angaben (ohne Verwaltungsfelder). */
const EXPOSE_LEER = {
  ueberschrift: null,
  beschreibung: null,
  ausstattungText: null,
  lageText: null,
  sonstiges: null,
  merkmale: [] as string[],
  freieMerkmale: [] as string[],
  kaltmieteCent: null,
  nebenkostenCent: null,
  kautionCent: null,
  freiAb: null,
  kontaktName: null,
  kontaktEmail: null,
  kontaktTelefon: null,
  rundgangUrl: null,
  fotoReihenfolge: [] as string[],
  titelbildId: null,
  grundrissId: null,
};

async function ladeRoh(id: string) {
  const w = await db.wohnung.findUnique({
    where: { id },
    include: {
      wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true, baujahr: true, energieausweis: true } },
      energieausweis: true,
      expose: true,
      mietverhaeltnisse: { orderBy: { beginn: "desc" }, select: { beginn: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, kautionCent: true } },
      dokumente: { where: { kategorie: { in: ["FOTO", "GRUNDRISS", "EXPOSE"] } }, select: DATEI_FELDER, orderBy: { erstelltAm: "asc" } },
    },
  });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  return w;
}

/**
 * Kontakt-Vorschlag aus den Vermietern der Einheit (wirksame Eigentümer, sonst Betreiber; Paket „eigentuemer“):
 * Namen gemeinsam („A und B“), E-Mail und Telefon des ersten, der sie hat; ohne Bankverbindung.
 */
async function vermieterKontakt(akteur: Akteur, wohnungId: string) {
  const { vermieter, quelle } = await vermieterDerEinheit(db, wohnungId);
  if (vermieter.length === 0) return null;
  // Eingeschränkte Sicht: von fremden Eigentümern nur der Name, E-Mail und Telefon nur der eigenen.
  const sicht = await ladeSicht(akteur);
  const erreichbar = vermieter.filter((v) => quelle !== "eigentuemer" || handeltFuer(sicht, v.id));
  return {
    name: vermieterBezeichnung(vermieter.map((v) => v.name)),
    email: erreichbar.find((v) => v.email)?.email ?? null,
    telefon: erreichbar.find((v) => v.telefon)?.telefon ?? null,
  };
}

/**
 * Alles für den Reiter „Exposé“ und das PDF: Angaben (Version 0, wenn noch keine gespeichert sind), Fotos in
 * Reihenfolge mit Titelbild, Grundrisse, Energieausweis des Gebäudes mit fehlenden Pflichtangaben, Vorschläge aus
 * vorhandenen Daten, erzeugte Exposés. Keine Daten von Mietern (nur Beträge des letzten Mietverhältnisses als Vorschlag).
 */
export async function holeExpose(akteur: Akteur, wohnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", UNBEKANNT);
  return ansichtAus(akteur, await ladeRoh(wohnungId));
}

/** Ansicht aus der geladenen Einheit (Rechte prüft der Aufrufer). */
async function ansichtAus(akteur: Akteur, w: Awaited<ReturnType<typeof ladeRoh>>) {
  const wohnungId = w.id;
  const stichtag = heute();
  const e = w.expose;
  const angaben = e ? { ...e } : { ...EXPOSE_LEER, id: null, wohnungId, version: 0, erstelltAm: null, geaendertAm: null };

  const datei = (d: (typeof w.dokumente)[number]) => ({
    id: d.id,
    titel: d.titel,
    mimeTyp: d.mimeTyp,
    dateiname: d.dateiname,
    groesse: d.groesse,
    version: d.version,
    erstelltAm: d.erstelltAm,
  });
  const fotos = ordneFotos(w.dokumente.filter((d) => d.kategorie === "FOTO"), angaben.fotoReihenfolge);
  const titelbild = titelbildVon(fotos, angaben.titelbildId);
  const grundrisse = w.dokumente.filter((d) => d.kategorie === "GRUNDRISS");
  // Gewählter Grundriss, sonst der neueste.
  const grundriss = grundrisse.find((g) => g.id === angaben.grundrissId) ?? grundrisse.at(-1) ?? null;

  const ortArt = energieausweisOrt(w.art);
  const ausweis = ortArt === "wohnung" ? (w.energieausweis ?? w.wohnobjekt.energieausweis) : w.wohnobjekt.energieausweis;
  const noetig = brauchtEnergieausweis(w.art);
  const ausweisAngaben = ausweis && { ...ausweis, kennwert: ausweis.kennwert?.toString() ?? null };

  const letztes = w.mietverhaeltnisse.find((m) => m.beginn.getTime() <= stichtag.getTime()) ?? w.mietverhaeltnisse[0] ?? null;
  const kontakt = await vermieterKontakt(akteur, w.id);

  return {
    wohnung: {
      id: w.id,
      art: w.art,
      bezeichnung: w.bezeichnung,
      lage: w.lage,
      wohnflaecheQm: w.wohnflaecheQm?.toString() ?? null,
      zimmer: w.zimmer?.toString() ?? null,
      grundstuecksflaecheQm: w.grundstuecksflaecheQm?.toString() ?? null,
      wohnobjekt: { id: w.wohnobjekt.id, name: w.wohnobjekt.name, strasse: w.wohnobjekt.strasse, plz: w.wohnobjekt.plz, ort: w.wohnobjekt.ort, baujahr: w.wohnobjekt.baujahr },
    },
    angaben,
    fotos: fotos.map((f) => ({ ...datei(f), titelbild: f.id === titelbild?.id })),
    grundrisse: grundrisse.map((g) => ({ ...datei(g), gewaehlt: g.id === grundriss?.id })),
    energieausweis: {
      noetig,
      /** Wo die Angaben gespeichert werden (Haus: an der Einheit, sonst am Wohnobjekt). */
      ort: ortArt === "wohnung" && !w.energieausweis && w.wohnobjekt.energieausweis ? ("wohnobjekt" as const) : ortArt,
      ortId: ortArt === "wohnung" && !w.energieausweis && w.wohnobjekt.energieausweis ? w.wohnobjekt.id : ortArt === "wohnung" ? w.id : w.wohnobjekt.id,
      angaben: ausweisAngaben,
      fehlend: noetig ? fehlendePflichtangaben(ausweisAngaben, stichtag) : [],
    },
    vorschlaege: {
      kaltmieteCent: letztes?.kaltmieteCent ?? null,
      nebenkostenCent: letztes?.nebenkostenVorauszahlungCent ?? null,
      kautionCent: letztes?.kautionCent ?? null,
      kontaktName: kontakt?.name ?? null,
      kontaktEmail: kontakt?.email ?? null,
      kontaktTelefon: kontakt?.telefon ?? null,
      ueberschrift: standardTitel(w.art, w.zimmer?.toString() ?? null, w.wohnobjekt.ort),
    },
    erzeugte: w.dokumente.filter((d) => d.kategorie === "EXPOSE").map(datei).reverse(),
  };
}

export type ExposeAnsicht = Awaited<ReturnType<typeof holeExpose>>;
/** Geladene Einheit samt Exposé und Dokumenten (für expose-pdf-daten.ts). */
export type ExposeRoh = Awaited<ReturnType<typeof ladeRoh>>;

/** Alle gespeicherten Exposé-Angaben (für REST/MCP), mit Einheit und Wohnobjekt. */
export async function listeExposes(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = anWohnungBedingung(await ladeSicht(akteur));
  await zaehleFuerBlatt(blatt, () => db.expose.count({ where }));
  return db.expose.findMany({
    where,
    ...blattAbfrage(blatt),
    select: {
      wohnungId: true,
      version: true,
      ueberschrift: true,
      geaendertAm: true,
      wohnung: { select: { art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
    },
    orderBy: [{ wohnung: { wohnobjekt: { name: "asc" } } }, { wohnung: { bezeichnung: "asc" } }, { wohnungId: "asc" }],
  });
}

/** Überschrift, wenn keine angegeben ist, z. B. „3-Zimmer-Wohnung in Musterstadt“. */
function standardTitel(art: string, zimmer: string | null, ort: string): string {
  const was = istEinheitArt(art) ? (art === "STELLPLATZ" ? "Stellplatz / Garage" : EINHEIT_ART_TEXT[art]) : "Wohnung";
  const n = zimmer === null ? null : Number(zimmer);
  const zimmerText = n && art !== "STELLPLATZ" ? `${n.toLocaleString("de-DE")}-Zimmer-` : "";
  return `${zimmerText}${was} zur Miete in ${ort}`;
}

/** Prüft Verweise auf Dokumente der Einheit (Titelbild, Grundriss, Reihenfolge). */
async function pruefeVerweise(tx: Tx, wohnungId: string, d: ExposeDaten) {
  const ids = [...(d.fotoReihenfolge ?? []), d.titelbildId, d.grundrissId].filter((x): x is string => !!x);
  if (ids.length === 0) return;
  const gefunden = await tx.dokument.findMany({ where: { id: { in: ids }, wohnungId }, select: { id: true, kategorie: true, mimeTyp: true } });
  const art = new Map(gefunden.map((g) => [g.id, g]));
  const fehler: Record<string, string> = {};
  if (d.titelbildId && art.get(d.titelbildId)?.kategorie !== "FOTO") fehler.titelbildId = "Das Titelbild muss ein Foto dieser Einheit sein.";
  if (d.grundrissId && art.get(d.grundrissId)?.kategorie !== "GRUNDRISS") fehler.grundrissId = "Bitte einen Grundriss dieser Einheit wählen.";
  if ((d.fotoReihenfolge ?? []).some((id) => art.get(id)?.kategorie !== "FOTO")) {
    fehler.fotoReihenfolge = "Die Reihenfolge darf nur Fotos dieser Einheit enthalten.";
  }
  if (Object.keys(fehler).length) throw new EingabeFehler(fehler);
}

/** Formular-/Schnittstellenfelder → Spalten (nur übergebene Felder). */
function zuPrisma(d: ExposeDaten): Prisma.ExposeUncheckedUpdateInput {
  const { kaltmiete, nebenkosten, kaution, ...rest } = d;
  const aus: Record<string, unknown> = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  if (kaltmiete !== undefined) aus.kaltmieteCent = kaltmiete;
  if (nebenkosten !== undefined) aus.nebenkostenCent = nebenkosten;
  if (kaution !== undefined) aus.kautionCent = kaution;
  return aus as Prisma.ExposeUncheckedUpdateInput;
}

/**
 * Speichert Angaben fürs Exposé (ab EDITOR); es ändern sich nur die übergebenen Felder. `baseVersion` 0 legt die
 * Angaben an (gibt es sie schon, Konflikt), sonst die zuletzt gelesene Version.
 */
export async function speichereExpose(akteur: Akteur, wohnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const neu = baseVersion === 0 || baseVersion === "0";
  const version = neu ? 0 : pruefeVersion(baseVersion);
  const daten = pruefe(exposeSchema, eingabe);
  const felder = zuPrisma(daten);
  await verlangeOrt(akteur, { wohnungId }, "aendern", UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      if (!(await tx.wohnung.findUnique({ where: { id: wohnungId }, select: { id: true } }))) throw new NichtGefundenFehler(UNBEKANNT);
      await pruefeVerweise(tx, wohnungId, daten);
      let e;
      if (neu) {
        e = await tx.expose.create({ data: { ...(felder as Prisma.ExposeUncheckedCreateInput), wohnungId } });
      } else {
        const { count } = await tx.expose.updateMany({ where: { wohnungId, version }, data: { ...felder, version: { increment: 1 } } as Prisma.ExposeUncheckedUpdateManyInput });
        await pruefeAktualisiert(count, () => tx.expose.findUnique({ where: { wohnungId } }), "Für diese Einheit gibt es noch keine Exposé-Angaben.");
        e = await tx.expose.findUniqueOrThrow({ where: { wohnungId } });
      }
      await auditEintrag(tx, akteur, neu ? "anlegen" : "aendern", "Expose", e.id, { wohnungId, felder: Object.keys(felder) });
      return e;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}

/**
 * Lädt ein Foto (nur Bilder) oder einen Grundriss (Bild oder PDF) an der Einheit hoch (ab EDITOR): ein Dokument wie
 * jeder Upload. Neue Fotos kommen ans Ende der Reihenfolge; höchstens 40 Fotos je Einheit.
 */
export async function fuegeExposeDateiHinzu(
  akteur: Akteur,
  wohnungId: string,
  kategorie: "FOTO" | "GRUNDRISS",
  datei: HochgeladeneDatei | null,
  titel?: string,
) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", UNBEKANNT);
  if (kategorie !== "FOTO" && kategorie !== "GRUNDRISS") throw new EingabeFehler({ kategorie: "Bitte FOTO oder GRUNDRISS angeben." });
  if (kategorie === "FOTO" && (await db.dokument.count({ where: { wohnungId, kategorie: "FOTO" } })) >= MAX_FOTOS) {
    throw new RegelFehler(`Höchstens ${MAX_FOTOS} Fotos je Einheit. Bitte erst ein Foto entfernen.`);
  }
  // Paket „sicher“: Bilder mit zu großen oder unlesbaren Maßen gar nicht erst annehmen (Grundriss als PDF bleibt).
  if (datei && bildTypAmInhalt(datei.inhalt)) pruefeFotoMasse(datei.inhalt);
  // Paket „nacharbeit8“: Fotos und Grundrisse behalten ihre volle Auflösung (Exposé, Portale); Ort und Gerät der Kamera nimmt
  // `legeDokumentAn` heraus, ohne ein Pixel zu ändern.
  // Der Titel ist die Bildunterschrift im Exposé: ohne Angabe der Dateiname, kein Vorschlag mit Einheit und Datum.
  const unterschrift = titel?.trim() || (datei ? titelAusDateiname(bereinigeDateiname(datei.name)) : undefined);
  return legeDokumentAn(akteur, { kategorie, wohnungId, titel: unterschrift }, datei, { herkunft: `Expose:${wohnungId}` });
}

/** Entfernt ein Foto oder einen Grundriss der Einheit samt Datei (Unterangabe: ab EDITOR über die Web-Sitzung). */
export async function entferneExposeDatei(akteur: Akteur, wohnungId: string, dokumentId: string) {
  verlangeUnterangabeLoeschen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Dieses Foto gibt es an dieser Einheit nicht.");
  const dok = await db.$transaction(async (tx) => {
    const d = await tx.dokument.findUnique({ where: { id: dokumentId }, select: { wohnungId: true, kategorie: true } });
    if (!d || d.wohnungId !== wohnungId || (d.kategorie !== "FOTO" && d.kategorie !== "GRUNDRISS")) {
      throw new NichtGefundenFehler("Dieses Foto gibt es an dieser Einheit nicht.");
    }
    return loescheDokumentInTx(tx, akteur, dokumentId, { herkunft: `Expose:${wohnungId}` });
  });
  if (dok) await raeumeDateiAuf(dok.sha256);
  return { wohnungId };
}

/**
 * Erzeugt das Exposé als PDF und legt es als Dokument (Kategorie EXPOSE) an der Einheit ab – nicht für Mieter
 * freigegeben. Nur ab EDITOR über die Web-Sitzung. Fehlende Energieausweis-Angaben verhindern nichts (die Oberfläche
 * weist vorher darauf hin). Liefert die Id des Dokuments zum Herunterladen.
 */
export async function erzeugeExposePdf(akteur: Akteur, wohnungId: string) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
  await verlangeOrt(akteur, { wohnungId }, "aendern", UNBEKANNT);
  const stichtag = heute();
  const w = await ladeRoh(wohnungId);
  const ansicht = await ansichtAus(akteur, w); // Rechte oben geprüft (ändern schließt lesen ein); Einheit nur einmal laden
  let pdf: Buffer;
  try {
    pdf = await exposeAlsPdf(await exposePdfDaten(w, ansicht, stichtag));
  } catch (fehler) {
    if (fehler instanceof RegelFehler) throw new RegelFehler(`Das Exposé ließ sich nicht erzeugen: ${fehler.message}`);
    throw fehler;
  }
  const hash = sha256(pdf);
  const datum = datumZuEingabe(stichtag);
  const neu = pruefeNeuesDokument({ titel: `Exposé ${w.bezeichnung} ${formatiereDatum(stichtag)}`, kategorie: "EXPOSE", datum, wohnungId });
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(
        tx,
        akteur,
        neu,
        { hash, dateiname: exposeDateiname(w.bezeichnung, datum), mimeTyp: "application/pdf", groesse: pdf.length },
        { herkunft: `Expose:${wohnungId}` },
      );
      return { dokumentId: dok.id, groesse: pdf.length, fehlend: ansicht.energieausweis.fehlend };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
