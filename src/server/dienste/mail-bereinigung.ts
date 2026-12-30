// Bereinigung des Altbestands aus dem E-Mail-Abruf (nur ADMIN in der Web-Sitzung, nie über REST/MCP):
// 1. Eingebettete Bilder (Signaturen, Logos), die vor der Erkennung beim Import als Dokumente abgelegt wurden.
// 2. Doppelte Dokumente: gleicher Inhalt (SHA-256) am selben Ort.
// Nichts wird automatisch gelöscht: Die Vorschau listet Kandidaten, gelöscht wird nur, was ein Mensch auswählt
// und bestätigt – und nur, wenn es beim Löschen noch Kandidat ist. Verwendete oder bearbeitete Dokumente
// (Beleg, Vertrag, Abrechnung, Freigabe, Exposé, KI, Notiz, umbenannt, umgehängt …) sind nie Kandidaten.

import type { Prisma } from "@/generated/prisma/client";
import { ORT_ARTEN, ORT_FELD, ortVon, type Ort } from "@/lib/dokument-ort";
import { leseVermerke, VERMERK_TEXT, vermerkeAlsJson } from "@/lib/email-vermerke";
import { gleicherVorgang, VORGANG_SPALTEN, vorgangVon } from "@/lib/vorgang/vorgang";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { bildAbmessungen, EINGEBETTET_MAX_KANTE, EINGEBETTET_OHNE_MASSE_MAX_BYTES, KLEINSTBILD_BYTES, type Abmessungen } from "@/server/gmail/bilder";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { loescheDokumentInTx, raeumeDateiAuf } from "./dokumente";

/** Ab so vielen E-Mails mit demselben Bild gilt es als wiederkehrend (Signatur) … */
export const WIEDERKEHREND_AB_EMAILS = 3;
/** … sofern es nicht größer ist (größere wiederkehrende Bilder sind eher zitierte Fotos: Doppelte). */
export const WIEDERKEHREND_MAX_BYTES = 300 * 1024;
/** Abmessungen werden nur aus Dateien bis zu dieser Größe gelesen. */
const LESEN_MAX_BYTES = 2 * 1024 * 1024;
/** Höchstzahl je Vorschau-Liste. */
export const MAX_KANDIDATEN = 500;

const DOK_FELDER = {
  id: true,
  titel: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  sha256: true,
  kategorie: true,
  notiz: true,
  fuerMieter: true,
  abrechnungsRolle: true,
  kiStatus: true,
  emailId: true,
  datum: true,
  erstelltAm: true,
  wohnobjektId: true,
  wohnungId: true,
  mietverhaeltnisId: true,
  abrechnungId: true,
  ...VORGANG_SPALTEN,
  email: { select: { ...VORGANG_SPALTEN, id: true, betreff: true, datum: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true } },
  _count: { select: { posten: true, buchungen: true, vertraege: true, mietvertragsentwuerfe: true, uebergabeprotokolle: true, kuendigungen: true } },
  // Paket „vertrag“: als unterschriebenes Exemplar, Nachtrag oder Anlage verknüpft
  vertragsunterschrift: { select: { id: true } },
} as const satisfies Prisma.DokumentSelect;

type Dok = Prisma.DokumentGetPayload<{ select: typeof DOK_FELDER }>;

export interface BildKandidat {
  id: string;
  titel: string;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  abmessungen: Abmessungen | null;
  gruende: string[];
  /** in so vielen E-Mails kommt dasselbe Bild vor */
  emails: number;
  email: { id: string; betreff: string; datum: Date } | null;
  ort: Ort | null;
}

export interface DoppelGruppe {
  sha256: string;
  ort: Ort | null;
  behalten: { id: string; titel: string; dateiname: string; erstelltAm: Date; emailId: string | null };
  duplikate: { id: string; titel: string; dateiname: string; groesse: number; erstelltAm: Date; email: { id: string; betreff: string } | null }[];
}

/** Titel, wie ihn der Import aus dem Dateinamen bildet (wie titelAusDateiname in dokumente.ts). */
function importTitel(dateiname: string): string {
  return dateiname.replace(/\.[^.]{1,5}$/, "").slice(0, 200) || dateiname;
}

function gleicherOrt(a: Ort | null, b: Ort | null): boolean {
  return a === null ? b === null : b !== null && a.art === b.art && a.id === b.id;
}

/** Ids, auf die Exposés oder Übergabeprotokolle ohne Fremdschlüssel verweisen. */
async function verwieseneIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [exposes, protokolle] = await Promise.all([
    db.expose.findMany({
      where: { OR: [{ titelbildId: { in: ids } }, { fotoReihenfolge: { hasSome: ids } }] },
      select: { titelbildId: true, fotoReihenfolge: true },
    }),
    db.uebergabeprotokoll.findMany({ where: { papierUnterschriftDokumentId: { in: ids } }, select: { papierUnterschriftDokumentId: true } }),
  ]);
  const s = new Set<string>();
  for (const e of exposes) [e.titelbildId, ...e.fotoReihenfolge].forEach((x) => x && s.add(x));
  for (const p of protokolle) if (p.papierUnterschriftDokumentId) s.add(p.papierUnterschriftDokumentId);
  return s;
}

/** Nirgends verwendet (Beleg, Vertrag, Posten, Mietvertrag, Protokoll, Exposé, von Hand einem Vorgang zugeordnet), nicht freigegeben, keine KI, keine Notiz. */
function unbenutzt(d: Dok, verwiesen: Set<string>): boolean {
  const c = d._count;
  return (
    c.posten + c.buchungen + c.vertraege + c.mietvertragsentwuerfe + c.uebergabeprotokolle + c.kuendigungen === 0 &&
    !d.vertragsunterschrift &&
    !d.fuerMieter &&
    d.abrechnungsRolle === null &&
    d.kiStatus === "KEINE" &&
    !d.notiz?.trim() &&
    // Folgt der Anhang nur dem Vorgang seiner E-Mail, ist das keine eigene Verwendung.
    gleicherVorgang(vorgangVon(d), (vorgangVon(d) && d.email && vorgangVon(d.email)) || null) &&
    !verwiesen.has(d.id)
  );
}

/** Seit dem Import unverändert: Kategorie, Titel aus dem Dateinamen, am Ort der E-Mail. */
function wieImportiert(d: Dok): boolean {
  return Boolean(d.email) && d.kategorie === "KORRESPONDENZ" && d.titel === importTitel(d.dateiname) && gleicherOrt(ortVon(d), ortVon(d.email!));
}

async function abmessungenVon(d: Dok): Promise<Abmessungen | null> {
  if (d.groesse > LESEN_MAX_BYTES || !(await dateiVorhanden(d.sha256))) return null;
  return bildAbmessungen(await leseAbgelegteDatei(d.sha256));
}

async function berechneBildKandidaten(): Promise<{ liste: BildKandidat[]; gesamt: number }> {
  const bilder = await db.dokument.findMany({
    where: { emailId: { not: null }, mimeTyp: { startsWith: "image/" } },
    select: DOK_FELDER,
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
  });
  const verwiesen = await verwieseneIds(bilder.map((b) => b.id));
  // In wie vielen E-Mails kommt derselbe Inhalt vor (über alle Dokumente aus E-Mails)?
  const hashes = [...new Set(bilder.map((b) => b.sha256))];
  const proHash = new Map<string, Set<string>>();
  if (hashes.length) {
    const alle = await db.dokument.findMany({ where: { sha256: { in: hashes }, emailId: { not: null } }, select: { sha256: true, emailId: true } });
    for (const x of alle) {
      if (!proHash.has(x.sha256)) proHash.set(x.sha256, new Set());
      proHash.get(x.sha256)!.add(x.emailId!);
    }
  }
  const liste: BildKandidat[] = [];
  for (const d of bilder) {
    if (!wieImportiert(d) || !unbenutzt(d, verwiesen)) continue;
    const masse = await abmessungenVon(d);
    const emails = proHash.get(d.sha256)?.size ?? 1;
    const gruende: string[] = [];
    if (d.groesse < KLEINSTBILD_BYTES) gruende.push("Kleinstbild unter 4 KB");
    else if (masse && Math.max(masse.breite, masse.hoehe) <= EINGEBETTET_MAX_KANTE) gruende.push(`klein: ${masse.breite} × ${masse.hoehe} px`);
    else if (!masse && d.groesse <= EINGEBETTET_OHNE_MASSE_MAX_BYTES) gruende.push("klein: unter 50 KB");
    if (emails >= WIEDERKEHREND_AB_EMAILS && d.groesse <= WIEDERKEHREND_MAX_BYTES) gruende.push(`gleiches Bild in ${emails} E-Mails`);
    if (gruende.length === 0) continue;
    if (/^image\d{3}\./i.test(d.dateiname)) gruende.push("Outlook-Name");
    liste.push({
      id: d.id,
      titel: d.titel,
      dateiname: d.dateiname,
      mimeTyp: d.mimeTyp,
      groesse: d.groesse,
      abmessungen: masse,
      gruende,
      emails,
      email: d.email ? { id: d.email.id, betreff: d.email.betreff, datum: d.email.datum } : null,
      ort: ortVon(d),
    });
  }
  return { liste: liste.slice(0, MAX_KANDIDATEN), gesamt: liste.length };
}

/** Wert eines Dokuments: das wertvollste einer Gruppe bleibt. */
function wert(d: Dok, verwiesen: Set<string>): number {
  let w = 0;
  if (!unbenutzt(d, verwiesen)) w += 100;
  if (d.kategorie !== "KORRESPONDENZ") w += 10;
  if (d.titel !== importTitel(d.dateiname)) w += 10;
  if (!d.emailId) w += 1; // von Hand hochgeladen
  return w;
}

function ortSchluessel(d: { wohnobjektId: string | null; wohnungId: string | null; mietverhaeltnisId: string | null; abrechnungId: string | null }): string {
  return ORT_ARTEN.map((a) => d[ORT_FELD[a]] ?? "").join("|");
}

async function berechneDoppelte(): Promise<{ liste: DoppelGruppe[]; gesamt: number }> {
  const gruppen = await db.dokument.groupBy({
    by: ["sha256", "wohnobjektId", "wohnungId", "mietverhaeltnisId", "abrechnungId"],
    _count: { _all: true },
    having: { sha256: { _count: { gt: 1 } } },
  });
  if (gruppen.length === 0) return { liste: [], gesamt: 0 };
  const docs = await db.dokument.findMany({
    where: { sha256: { in: [...new Set(gruppen.map((g) => g.sha256))] } },
    select: DOK_FELDER,
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  const verwiesen = await verwieseneIds(docs.map((d) => d.id));
  const nachSchluessel = new Map<string, Dok[]>();
  for (const d of docs) {
    const k = `${d.sha256}#${ortSchluessel(d)}`;
    if (!nachSchluessel.has(k)) nachSchluessel.set(k, []);
    nachSchluessel.get(k)!.push(d);
  }
  const liste: DoppelGruppe[] = [];
  for (const gruppe of nachSchluessel.values()) {
    if (gruppe.length < 2) continue;
    // Stabil: höchster Wert, bei Gleichstand das älteste (Reihenfolge der Abfrage).
    const behalten = gruppe.reduce((a, b) => (wert(b, verwiesen) > wert(a, verwiesen) ? b : a));
    const duplikate = gruppe.filter((d) => d.id !== behalten.id && unbenutzt(d, verwiesen));
    if (duplikate.length === 0) continue;
    liste.push({
      sha256: behalten.sha256,
      ort: ortVon(behalten),
      behalten: { id: behalten.id, titel: behalten.titel, dateiname: behalten.dateiname, erstelltAm: behalten.erstelltAm, emailId: behalten.emailId },
      duplikate: duplikate.map((d) => ({
        id: d.id,
        titel: d.titel,
        dateiname: d.dateiname,
        groesse: d.groesse,
        erstelltAm: d.erstelltAm,
        email: d.email ? { id: d.email.id, betreff: d.email.betreff } : null,
      })),
    });
  }
  return { liste: liste.slice(0, MAX_KANDIDATEN), gesamt: liste.length };
}

/** Vorschau beider Listen (nur ADMIN). */
export async function listeBereinigungsKandidaten(akteur: Akteur) {
  verlangeVerwalten(akteur);
  const [bilder, doppelte] = await Promise.all([berechneBildKandidaten(), berechneDoppelte()]);
  return { bilder, doppelte };
}

/** Vermerk an der E-Mail des entfernten Dokuments (in der Transaktion). */
async function vermerkeAnEmail(tx: Tx, emailId: string, vermerk: { name: string; grund: string; dokumentId: string | null }) {
  const e = await tx.email.findUnique({ where: { id: emailId }, select: { uebersprungeneAnhaenge: true } });
  if (!e) return;
  const liste = [...leseVermerke(e.uebersprungeneAnhaenge), { ...vermerk, art: "bereinigt" as const }];
  await tx.email.update({ where: { id: emailId }, data: { uebersprungeneAnhaenge: vermerkeAlsJson(liste) as unknown as Prisma.InputJsonValue } });
}

/**
 * Löscht die ausgewählten Kandidaten (nur ADMIN). Jede Id wird gegen die aktuelle Vorschau geprüft; was inzwischen
 * verwendet oder bearbeitet wurde, bleibt (zählt als übersprungen). Je Dokument AuditLog und Vermerk an der E-Mail;
 * die Datei verschwindet erst, wenn kein anderes Dokument sie nutzt.
 */
export async function bereinigeDokumente(akteur: Akteur, eingabe: { art: unknown; ids: unknown }) {
  verlangeVerwalten(akteur);
  const art = eingabe.art;
  if (art !== "bilder" && art !== "doppelte") throw new EingabeFehler({ art: "Unbekannte Bereinigung." }, "Unbekannte Bereinigung.");
  const ids = Array.isArray(eingabe.ids) ? [...new Set(eingabe.ids.filter((x): x is string => typeof x === "string" && x.length > 0))] : [];
  if (ids.length === 0) throw new EingabeFehler({ ids: "Bitte mindestens einen Eintrag auswählen." }, "Bitte mindestens einen Eintrag auswählen.");

  // Aktueller Stand: Id → Grund und ggf. behaltenes Dokument.
  // `grund` geht ins AuditLog (nur Administratoren), `vermerk` an die E-Mail – dort ohne Titel des behaltenen
  // Dokuments (Paket „sicher“: die Anzeige holt ihn aus dem Verweis, nur im Bereich des Lesers).
  const erlaubt = new Map<string, { grund: string; vermerk: string; behaltenId: string | null }>();
  if (art === "bilder") {
    for (const k of (await berechneBildKandidaten()).liste) {
      const grund = `eingebettetes Bild (${k.gruende.join(", ")})`;
      erlaubt.set(k.id, { grund, vermerk: `nachträglich entfernt: ${grund}`, behaltenId: null });
    }
  } else {
    for (const g of (await berechneDoppelte()).liste) {
      for (const d of g.duplikate) {
        erlaubt.set(d.id, { grund: `doppelt, gleicher Inhalt wie „${g.behalten.titel}“`, vermerk: VERMERK_TEXT.bereinigtDoppelt, behaltenId: g.behalten.id });
      }
    }
  }
  const auswahl = ids.filter((id) => erlaubt.has(id));
  const hashes = await db.$transaction(
    async (tx) => {
      const h: string[] = [];
      for (const id of auswahl) {
        const { grund, vermerk, behaltenId } = erlaubt.get(id)!;
        const dok = await loescheDokumentInTx(tx, akteur, id, { quelle: "Bereinigung", grund });
        if (!dok) continue;
        h.push(dok.sha256);
        if (dok.emailId) await vermerkeAnEmail(tx, dok.emailId, { name: dok.dateiname, grund: vermerk, dokumentId: behaltenId });
      }
      if (h.length > 0) await auditEintrag(tx, akteur, "bereinigen", "Dokument", art, { art, geloescht: h.length, uebersprungen: ids.length - h.length });
      return h;
    },
    { timeout: 60_000 },
  );
  for (const hash of new Set(hashes)) await raeumeDateiAuf(hash);
  return { geloescht: hashes.length, uebersprungen: ids.length - hashes.length };
}
