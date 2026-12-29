// Schäden am Wohnobjekt oder an der Einheit (Paket „schaeden“): lesen, anlegen, ändern, löschen. Regeln: src/lib/schaeden/.
// Genau ein Ort, nach dem Anlegen fest; optional ein Mietverhältnis der Einheit.
//
// Rechte: lesen ab VIEWER, anlegen und ändern ab EDITOR (auch per Key), löschen ab EDITOR nur in der Web-Oberfläche. Eine
// Mitteilung an den Mieter schreibt nur ein Mensch in der Web-Oberfläche. Mieter haben hier nichts zu suchen – ihr Weg ist
// mieterportal-schaeden.ts. Beschreibungen aus dem Mieterbereich sind Texte Dritter.
//
// `aendereSchaden` ersetzt je genanntem Teil alle Felder dieses Teils in einer Transaktion mit einer Version; jede
// Änderung außer an den Stammdaten zählt als Bewegung (`bewegtAm`, „Was steht an“).
// Was der Mieter an seiner Meldung sieht (Status, Mitteilung, Termin), setzt bei einer Änderung `neuesFuerMieterAm` – der Hinweis
// „Neues zu Ihrer Meldung“ im Mieterbereich, gleich ob die Änderung aus der Web-Oberfläche oder über einen API-Key kommt.
// Verknüpfungen: schaeden-bezuege.ts, Fotos: schaeden-fotos.ts, Schreiben: schaeden-schreiben.ts.

import type { Prisma } from "@/generated/prisma/client";
import { heute as heuteBerechnen } from "@/lib/datum";
import type { SchadenStatus } from "@/lib/schaeden/arten";
import { abgeschlossenAmNach, istMietermeldung } from "@/lib/schaeden/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { kontaktBedingung, ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { neueZuordnungen, waehlbarAmObjekt } from "@/server/kontakte/zuordnung";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { seitenLage } from "./blatt";
import { raeumeDateiAuf } from "./dokument-ablage";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, verlangeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { schadenBedingung, type SchadenFilter } from "./schaeden-filter";
import { kostentraegerSchema, schadenSchema, verlaufSchema, versicherungSchema, vorgangSchema, type SchadenDaten, type VerlaufDaten, type VorgangDaten } from "./schaeden-schemata";

export const UNBEKANNT_SCHADEN = "Diesen Schaden gibt es nicht.";
export const PRO_SEITE = 50;
export const MELDUNG_MIETERTEXT =
  "Titel, Beschreibung, Ort und Meldetag stammen aus der Meldung des Mieters und bleiben, wie er sie geschrieben hat. Eigene Angaben bitte als interne Notiz in den Verlauf schreiben.";
export const MELDUNG_NUR_WEB_MITTEILUNG = "Eine Mitteilung an den Mieter schreibt nur ein Mensch in der Web-Oberfläche – kein API-Key oder Assistent.";
export const MELDUNG_KEINE_MIETERMELDUNG = "Eine Mitteilung im Mieterbereich gibt es nur zu Schäden, die der Mieter dort gemeldet hat.";
export const MELDUNG_MV_FREMD = "Dieses Mietverhältnis gehört nicht zu dieser Einheit.";
export const MELDUNG_KONTAKT_FREMD = "Beauftragt werden kann nur ein Kontakt dieses Wohnobjekts oder ein allgemeiner Kontakt.";
export const MELDUNG_VERTRAG_FREMD = "Bitte einen Vertrag der Kategorie „Versicherung“ dieser Einheit, ihres Objekts oder einen übergreifenden wählen.";

const ORT_AUSWAHL = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;
const MIT_BEZUG = {
  ...ORT_AUSWAHL,
  mietverhaeltnis: { select: { id: true, beginn: true, ende: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
  kontakt: { select: { id: true, name: true, firma: true, telefon: true, mobil: true, email: true } },
  versicherungVertrag: { select: { id: true, name: true, anbieter: true } },
  _count: { select: { fotos: true } },
} satisfies Prisma.SchadenInclude;
type MitBezug = Prisma.SchadenGetPayload<{ include: typeof MIT_BEZUG }>;

/** Offene vor abgeschlossenen, dringendste zuerst, darin die neuesten. */
const REIHENFOLGE: Prisma.SchadenOrderByWithRelationInput[] = [{ abgeschlossenAm: { sort: "desc", nulls: "first" } }, { dringlichkeit: "desc" }, { gemeldetAm: "desc" }, { erstelltAm: "desc" }, { id: "asc" }];

/** Handwerker und Versicherungsvertrag können außerhalb des Bereichs einer eingeschränkten Person liegen – dann ohne Verweis. */
async function ohneFremdeBezuege<T extends MitBezug>(akteur: Akteur, liste: T[]): Promise<T[]> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return liste;
  const kIds = liste.flatMap((x) => (x.kontaktId ? [x.kontaktId] : []));
  const vIds = liste.flatMap((x) => (x.versicherungVertragId ? [x.versicherungVertragId] : []));
  const [k, v] = await Promise.all([
    kIds.length ? db.kontakt.findMany({ where: undBereich({ id: { in: kIds } }, kontaktBedingung(s)), select: { id: true } }) : [],
    vIds.length ? db.vertrag.findMany({ where: undBereich({ id: { in: vIds } }, objektOderWohnungBedingung(s)), select: { id: true } }) : [],
  ]);
  const ok = new Set([...k, ...v].map((x) => x.id));
  return liste.map((x) => ({
    ...x,
    ...(x.kontaktId && !ok.has(x.kontaktId) ? { kontaktId: null, kontakt: null } : {}),
    ...(x.versicherungVertragId && !ok.has(x.versicherungVertragId) ? { versicherungVertragId: null, versicherungVertrag: null } : {}),
  }));
}

/** Schäden nach Filter, seitenweise. */
export async function listeSchaeden(akteur: Akteur, f: SchadenFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await verlangeFinanzOrt(akteur, f.ort, "lesen");
  if (f.mietverhaeltnisId) await verlangeOrt(akteur, { mietverhaeltnisId: f.mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  const where = undBereich(schadenBedingung(f), objektOderWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.schaden.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const eintraege = await db.schaden.findMany({ where, include: MIT_BEZUG, orderBy: REIHENFOLGE, skip: ab, take: proSeite });
  return { eintraege: await ohneFremdeBezuege(akteur, eintraege), gesamt, seite, seiten, ab, proSeite };
}

/** Ein Schaden mit Verlauf (neueste zuerst) und Fotos. */
export async function holeSchaden(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const x = await db.schaden.findUnique({ where: { id }, include: MIT_BEZUG });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
  await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(x)), "lesen", UNBEKANNT_SCHADEN);
  const [verlauf, fotos] = await Promise.all([
    db.schadenVerlauf.findMany({
      where: { schadenId: id },
      select: { id: true, vonStatus: true, nachStatus: true, notiz: true, mitteilung: true, ergaenzung: true, fotos: true, ueberKey: true, erstelltAm: true, nutzer: { select: { name: true, email: true, rolle: true } } },
      orderBy: [{ erstelltAm: "desc" }, { id: "desc" }],
    }),
    db.schadenFoto.findMany({ where: { schadenId: id }, select: { id: true, vomMieter: true, dateiname: true, erstelltAm: true, imEingang: true }, orderBy: { reihenfolge: "asc" } }),
  ]);
  return { ...(await ohneFremdeBezuege(akteur, [x]))[0], verlauf, fotos };
}
export type SchadenAnsicht = Awaited<ReturnType<typeof holeSchaden>>;
export type SchadenZeile = Awaited<ReturnType<typeof listeSchaeden>>["eintraege"][number];

async function objektIdVon(tx: Tx, ort: FinanzOrt): Promise<string> {
  if (ort.art === "wohnobjekt") return ort.id;
  return (await tx.wohnung.findUniqueOrThrow({ where: { id: ort.id }, select: { wohnobjektId: true } })).wohnobjektId;
}

async function pruefeMietverhaeltnis(tx: Tx, ort: FinanzOrt, id: string | null) {
  if (!id) return;
  const mv = ort.art === "wohnung" ? await tx.mietverhaeltnis.findUnique({ where: { id }, select: { wohnungId: true } }) : null;
  if (mv?.wohnungId !== ort.id) throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_FREMD });
}

function pruefeMeldetag(tag: Date | null, heute: Date) {
  if (tag && tag.getTime() > heute.getTime()) throw new EingabeFehler({ gemeldetAm: "Der Meldetag darf nicht in der Zukunft liegen." });
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeSchadenAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const d = pruefe(schadenSchema, eingabe);
  const heute = heuteBerechnen();
  if (d.gemeldetVon === "MIETERBEREICH") throw new EingabeFehler({ gemeldetVon: "„Mieterbereich“ entsteht nur, wenn der Mieter dort selbst meldet." });
  pruefeMeldetag(d.gemeldetAm, heute);
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return db.$transaction(async (tx) => {
    await pruefeFinanzOrt(tx, ort);
    await pruefeMietverhaeltnis(tx, ort, d.mietverhaeltnisId);
    const x = await tx.schaden.create({ data: { ...d, gemeldetAm: d.gemeldetAm ?? heute, ...finanzOrtFelder(ort) } });
    await tx.schadenVerlauf.create({ data: { schadenId: x.id, nachStatus: "GEMELDET", nutzerId: akteur.nutzer.id, ueberKey: akteur.art === "key" } });
    await auditEintrag(tx, akteur, "anlegen", "Schaden", x.id, { ...finanzOrtFelder(ort), titel: x.titel, dringlichkeit: x.dringlichkeit });
    return x;
  });
}

/** Teile eines Schadens; fehlende Teile bleiben unverändert, genannte ersetzen alle ihre Felder. */
export interface SchadenTeile {
  stammdaten?: unknown;
  vorgang?: unknown;
  kostentraeger?: unknown;
  versicherung?: unknown;
  verlauf?: unknown;
}

type Stand = Prisma.SchadenGetPayload<object>;
const wert = (w: unknown) => (w instanceof Date ? w.getTime() : (w ?? null));
const HANDWERKER = ["kontaktId", "beauftragtAm"] as const;
const TERMIN = ["terminAm", "terminVon", "terminBis"] as const;

async function stammdaten(tx: Tx, stand: Stand, d: SchadenDaten, heute: Date): Promise<Prisma.SchadenUncheckedUpdateManyInput> {
  const neu = { ...d, gemeldetAm: d.gemeldetAm ?? stand.gemeldetAm };
  if (istMietermeldung(stand)) {
    // Regel 3 (regeln.ts): Der Text des Mieters bleibt, die Einordnung darf sich ändern.
    const fest = ["titel", "beschreibung", "raum", "gemeldetAm", "gemeldetVon", "mietverhaeltnisId"] as const;
    if (fest.some((f) => wert(neu[f]) !== wert(stand[f]))) throw new RegelFehler(MELDUNG_MIETERTEXT);
    return { dringlichkeit: d.dringlichkeit, kategorie: d.kategorie };
  }
  if (d.gemeldetVon === "MIETERBEREICH") throw new EingabeFehler({ gemeldetVon: "„Mieterbereich“ entsteht nur, wenn der Mieter dort selbst meldet." });
  pruefeMeldetag(d.gemeldetAm, heute);
  await pruefeMietverhaeltnis(tx, finanzOrtVon(stand), d.mietverhaeltnisId);
  return neu;
}

async function vorgang(tx: Tx, akteur: Akteur, stand: Stand, d: VorgangDaten): Promise<Prisma.SchadenUncheckedUpdateManyInput> {
  let kontaktId = d.kontaktId;
  if (kontaktId === "neu") {
    // Neuer Handwerker am Wohnobjekt, ohne E-Mail-Adresse (die steuert, welche Post abgeholt wird) und nie für Mieter freigegeben.
    const wohnobjektId = await objektIdVon(tx, finanzOrtVon(stand));
    await verlangeWohnobjekt(akteur, wohnobjektId, "aendern");
    const k = await tx.kontakt.create({ data: { rolle: "HANDWERKER", name: d.neuName ?? "", firma: d.neuFirma, telefon: d.neuTelefon, anschrift: d.neuAnschrift, ...neueZuordnungen([wohnobjektId]) } });
    await auditEintrag(tx, akteur, "anlegen", "Kontakt", k.id, { wohnobjektId, rolle: "HANDWERKER", name: k.name || k.firma });
    kontaktId = k.id;
  } else if (kontaktId && kontaktId !== stand.kontaktId) {
    const amOrt = waehlbarAmObjekt(await objektIdVon(tx, finanzOrtVon(stand)));
    const k = await tx.kontakt.findFirst({ where: undBereich<Prisma.KontaktWhereInput>({ AND: [{ id: kontaktId }, amOrt] }, kontaktBedingung(await ladeSicht(akteur))), select: { id: true } });
    if (!k) throw new EingabeFehler({ kontaktId: MELDUNG_KONTAKT_FREMD });
  } else if (!kontaktId && stand.kontaktId) {
    // Paket „kontakte“: Ein Handwerker außerhalb des Bereichs der Person steht im Formular als „noch niemand“ – nicht still löschen.
    const s = await ladeSicht(akteur);
    if (s.bereich && (await tx.kontakt.count({ where: undBereich<Prisma.KontaktWhereInput>({ id: stand.kontaktId }, kontaktBedingung(s)) })) === 0) kontaktId = stand.kontaktId;
  }
  return { kontaktId, beauftragtAm: d.beauftragtAm, terminAm: d.terminAm, terminVon: d.terminVon, terminBis: d.terminBis, kostenschaetzungCent: d.kostenschaetzung };
}

async function versicherung(tx: Tx, akteur: Akteur, stand: Stand, eingabe: unknown): Promise<Prisma.SchadenUncheckedUpdateManyInput> {
  const { erstattungErwartet, ...d } = pruefe(versicherungSchema, eingabe);
  if (d.versicherungVertragId && d.versicherungVertragId !== stand.versicherungVertragId) {
    const objektId = await objektIdVon(tx, finanzOrtVon(stand));
    const orte = [{ wohnobjektId: objektId }, ...(stand.wohnungId ? [{ wohnungId: stand.wohnungId }] : []), { wohnobjektId: null, wohnungId: null }];
    const v = await tx.vertrag.findFirst({
      where: undBereich({ id: d.versicherungVertragId, kategorie: "VERSICHERUNG" as const, OR: orte }, objektOderWohnungBedingung(await ladeSicht(akteur))),
      select: { id: true },
    });
    if (!v) throw new EingabeFehler({ versicherungVertragId: MELDUNG_VERTRAG_FREMD });
  }
  return { ...d, erstattungErwartetCent: erstattungErwartet };
}

function pruefeMitteilung(akteur: Akteur, stand: Stand, v: VerlaufDaten | null) {
  if (!v?.mitteilung) return;
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_MITTEILUNG);
  if (!istMietermeldung(stand)) throw new EingabeFehler({ mitteilung: MELDUNG_KEINE_MIETERMELDUNG });
}

/** Ändert die genannten Teile (siehe Dateikopf). */
export async function aendereSchaden(akteur: Akteur, id: string, baseVersion: unknown, teile: SchadenTeile) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const heute = heuteBerechnen();
  const s = teile.stammdaten === undefined ? null : pruefe(schadenSchema, teile.stammdaten);
  const v = teile.vorgang === undefined ? null : pruefe(vorgangSchema, teile.vorgang);
  const k = teile.kostentraeger === undefined ? null : pruefe(kostentraegerSchema, teile.kostentraeger);
  const e = teile.verlauf === undefined ? null : pruefe(verlaufSchema, teile.verlauf);
  if (e && !e.status && !e.notiz && !e.mitteilung) throw new EingabeFehler({ notiz: "Bitte einen neuen Status wählen oder etwas eintragen." });
  return db.$transaction(async (tx) => {
    const stand = await tx.schaden.findUnique({ where: { id } });
    if (!stand) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
    await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(stand)), "aendern", UNBEKANNT_SCHADEN);
    pruefeMitteilung(akteur, stand, e);
    const data: Prisma.SchadenUncheckedUpdateManyInput = { version: { increment: 1 } };
    if (s) Object.assign(data, await stammdaten(tx, stand, s, heute));
    if (v) Object.assign(data, await vorgang(tx, akteur, stand, v));
    if (k) {
      const mitForderung = k.kostentraeger === "MIETER" || k.kostentraeger === "GETEILT";
      Object.assign(data, { kostentraeger: k.kostentraeger, kostentraegerNotiz: k.kostentraegerNotiz, forderungCent: mitForderung ? k.forderung : null, forderungNotiz: mitForderung ? k.forderungNotiz : null });
    }
    if (teile.versicherung !== undefined) Object.assign(data, await versicherung(tx, akteur, stand, teile.versicherung));
    const status: SchadenStatus = e?.status ?? v?.status ?? stand.status;
    const gewechselt = status !== stand.status;
    if (gewechselt) Object.assign(data, { status, abgeschlossenAm: abgeschlossenAmNach(stand, status, heute) });
    const jetzt = new Date();
    if (e || v || k || teile.versicherung !== undefined) data.bewegtAm = jetzt;
    const geaendert = (felder: readonly (keyof Stand)[]) => v !== null && felder.some((f) => wert(data[f]) !== wert(stand[f]));
    const termin = geaendert(TERMIN);
    if (termin || geaendert(HANDWERKER)) data.vorgangAm = jetzt;
    if (istMietermeldung(stand) && (gewechselt || e?.mitteilung || termin)) data.neuesFuerMieterAm = jetzt;
    const { count } = await tx.schaden.updateMany({ where: { id, version }, data });
    await pruefeAktualisiert(count, () => tx.schaden.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_SCHADEN);
    if (gewechselt || e?.notiz || e?.mitteilung) {
      await tx.schadenVerlauf.create({
        data: {
          schadenId: id,
          vonStatus: gewechselt ? stand.status : null,
          nachStatus: gewechselt ? status : null,
          notiz: e?.notiz ?? null,
          mitteilung: e?.mitteilung ?? null,
          nutzerId: akteur.nutzer.id,
          ueberKey: akteur.art === "key",
        },
      });
    }
    await auditEintrag(tx, akteur, "aendern", "Schaden", id, {
      teile: Object.entries(teile).flatMap(([name, t]) => (t === undefined ? [] : [name])),
      ...(gewechselt ? { von: stand.status, nach: status } : {}),
      ...(e?.mitteilung ? { mitteilungAnMieter: true } : {}),
    });
    return tx.schaden.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Löscht einen Schaden mit Verlauf und Fotos. Buchungen, Dokumente und Aufgaben bleiben, nur ihre Verknüpfung entfällt
 * (SET NULL). Nur in der Web-Oberfläche.
 */
export async function loescheSchaden(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  const { ort, hashes } = await db.$transaction(async (tx) => {
    const x = await tx.schaden.findUnique({ where: { id }, include: { fotos: { select: { sha256: true } } } });
    if (!x) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
    const ort = finanzOrtVon(x);
    await verlangeOrt(akteur, finanzOrtFelder(ort), "aendern", UNBEKANNT_SCHADEN);
    await tx.ausgehendeMail.deleteMany({ where: { schadenId: id, status: "ENTWURF" } });
    await tx.schaden.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Schaden", id, { ...finanzOrtFelder(ort), titel: x.titel, fotos: x.fotos.length, gemeldetVon: x.gemeldetVon });
    return { ort, hashes: x.fotos.map((f) => f.sha256) };
  });
  for (const hash of new Set(hashes)) await raeumeDateiAuf(hash);
  return ort;
}
