// Quellen der Suche als Liste: je Quelle Name, Bezeichnung und Abfrage. Eine weitere Quelle ist ein weiterer
// Eintrag in QUELLEN (Aufgaben und Verträge: quellen-vorgaenge.ts). Abfragen als parametrisiertes Raw-SQL; Rechte prüft der
// Dienst `suche` vor dem Aufruf.

import { STATUS_BEZEICHNUNG, type ObjektStatus } from "@/lib/objekt-status";
import { Prisma } from "@/generated/prisma/client";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { KONTAKT_ROLLE_BEZEICHNUNG, type KontaktRolle } from "@/lib/kontakt-rolle";
import { einheitText } from "@/lib/nutzung";
import { db } from "@/server/db";
import type { Bereich, OrtVerweis, SuchSicht } from "./orte";
import { eigentuemer } from "./quellen-eigentuemer";
import { interessenten } from "./quellen-interessenten";
import { aufgaben, vertraege } from "./quellen-vorgaenge";
import { wissen } from "./quellen-wissen";
import { auszug, DOKUMENT_VEKTOR, einfacheAbfrage, EMAIL_VEKTOR, inListe, tsquery } from "./volltext";

export interface SuchKontext {
  /** Aufbereitete Eingabe (für websearch_to_tsquery). */
  text: string;
  /** Wörter für den Teilwort-Vergleich. */
  woerter: string[];
  /** Nur Treffer in diesem Bereich (Ort-Filter); null = überall. */
  bereich: Bereich | null;
  /** Eingeschränkte Sicht (Paket „zugang“): zusätzlich nur Treffer darin; null = uneingeschränkt. */
  sicht: SuchSicht | null;
  /** Höchstzahl der Zeilen (eine mehr als angezeigt, damit „mehr“ erkannt wird). */
  zeilen: number;
}

export interface RohTreffer {
  id: string;
  titel: string;
  untertitel: string | null;
  /** Auszug mit Markierungen aus `ts_headline` (wird im Dienst in Abschnitte zerlegt). */
  auszug: string | null;
  datum: Date | null;
  rang: number;
  ort: OrtVerweis | null;
  link: string;
  /** Nach allen übrigen Treffern der Quelle (z. B. erledigte Aufgaben). */
  nachrangig?: boolean;
}

export interface SuchQuelle {
  name: string;
  bezeichnung: string;
  suche(k: SuchKontext): Promise<RohTreffer[]>;
}

const raw = Prisma.raw;
const leer = Prisma.empty;

/** Ort eines Dokuments oder einer E-Mail (Spalten wohnobjektId … abrechnungId, dann Hausverwaltung). */
function ortAus(z: {
  wohnobjektId?: string | null;
  wohnungId?: string | null;
  mietverhaeltnisId?: string | null;
  abrechnungId?: string | null;
  hausverwaltungId?: string | null;
}): OrtVerweis | null {
  if (z.abrechnungId) return { art: "abrechnung", id: z.abrechnungId };
  if (z.mietverhaeltnisId) return { art: "mietverhaeltnis", id: z.mietverhaeltnisId };
  if (z.wohnungId) return { art: "wohnung", id: z.wohnungId };
  if (z.wohnobjektId) return { art: "wohnobjekt", id: z.wohnobjektId };
  if (z.hausverwaltungId) return { art: "hausverwaltung", id: z.hausverwaltungId };
  return null;
}

/** Bereichs-Bedingung für Tabellen mit den vier Ort-Spalten. */
function ortSpaltenImBereich(alias: string, b: Bereich | null): Prisma.Sql {
  if (!b) return leer;
  const s = (spalte: string) => raw(`${alias}."${spalte}"`);
  return Prisma.sql`AND (${inListe(s("wohnobjektId"), b.wohnobjekte)} OR ${inListe(s("wohnungId"), b.wohnungen)}
    OR ${inListe(s("mietverhaeltnisId"), b.mietverhaeltnisse)} OR ${inListe(s("abrechnungId"), b.abrechnungen)})`;
}

/** Ort-Filter und eingeschränkte Sicht zusammen (beide wirken, jeweils nur wenn gesetzt). */
export function imBereichUndSicht(k: SuchKontext, f: (b: Bereich) => Prisma.Sql, sichtF: (s: SuchSicht) => Prisma.Sql = f): Prisma.Sql {
  return Prisma.sql`${k.bereich ? f(k.bereich) : leer} ${k.sicht ? sichtF(k.sicht) : leer}`;
}

/** Eingeschränkte Sicht: Dokumente bzw. E-Mails ohne Ort nur aus der eigenen Gmail-Verbindung. */
function eigenePost(alias: string, s: SuchSicht, ueberEmail: boolean): Prisma.Sql {
  const ohneOrt = raw(`${alias}."wohnobjektId" IS NULL AND ${alias}."wohnungId" IS NULL AND ${alias}."mietverhaeltnisId" IS NULL AND ${alias}."abrechnungId" IS NULL`);
  const email = ueberEmail
    ? Prisma.sql`${raw(`${alias}."emailId"`)} IN (SELECT x.id FROM "Email" x WHERE x."abgerufenVonId" = ${s.nutzerId}
        AND x."wohnobjektId" IS NULL AND x."wohnungId" IS NULL AND x."mietverhaeltnisId" IS NULL AND x."abrechnungId" IS NULL)`
    : Prisma.sql`${raw(`${alias}."abgerufenVonId"`)} = ${s.nutzerId}`;
  return Prisma.sql`(${ohneOrt} AND ${email})`;
}

function ortOderEigenePost(alias: string, s: SuchSicht, ueberEmail: boolean): Prisma.Sql {
  const ort = ortSpaltenImBereich(alias, s);
  // ortSpaltenImBereich beginnt mit AND (…): hier als Alternative zur eigenen Post
  return Prisma.sql`AND (${Prisma.sql`true ${ort}`} OR ${eigenePost(alias, s, ueberEmail)})`;
}

type OrtZeile = { wohnobjektId: string | null; wohnungId: string | null; mietverhaeltnisId: string | null; abrechnungId: string | null };

const dokumente: SuchQuelle = {
  name: "dokumente",
  bezeichnung: "Dokumente",
  async suche(k) {
    const zeilen = await db.$queryRaw<(OrtZeile & { id: string; titel: string; dateiname: string; datum: Date; rang: number; auszug: string | null; emailId: string | null; textQuelle: string | null })[]>`
      SELECT d.id, d.titel, d.dateiname, d."textQuelle"::text AS "textQuelle", coalesce(d.datum, d."erstelltAm") AS datum, d."wohnobjektId", d."wohnungId",
        d."mietverhaeltnisId", d."abrechnungId", d."emailId", t.rang,
        ${auszug(Prisma.sql`concat_ws(E'\n', d.notiz, d.text)`, k.text)} AS auszug
      FROM (
        SELECT d.id, ts_rank(${DOKUMENT_VEKTOR}, ${tsquery(k.text)}) AS rang, coalesce(d.datum, d."erstelltAm") AS datum
        FROM "Dokument" d
        WHERE NOT d.geschuetzt AND ${DOKUMENT_VEKTOR} @@ ${tsquery(k.text)} ${ortSpaltenImBereich("d", k.bereich)} ${k.sicht ? ortOderEigenePost("d", k.sicht, true) : leer}
        ORDER BY rang DESC, datum DESC, d.id
        LIMIT ${k.zeilen}
      ) t JOIN "Dokument" d ON d.id = t.id
      ORDER BY t.rang DESC, t.datum DESC, d.id`;
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.titel,
      // Kennzeichen der Herkunft (Paket „ocr“): erkannter Text kann Fehler enthalten.
      untertitel: z.textQuelle === "TEXTERKENNUNG" ? `${z.dateiname} · Text per Texterkennung` : z.dateiname,
      auszug: z.auszug,
      datum: z.datum,
      rang: Number(z.rang),
      ort: ortAus(z),
      link: `/dokumente/${z.id}`,
    }));
  },
};

const emails: SuchQuelle = {
  name: "emails",
  bezeichnung: "E-Mails",
  async suche(k) {
    const zeilen = await db.$queryRaw<(OrtZeile & { id: string; betreff: string; von: string; datum: Date; rang: number; auszug: string | null; hausverwaltungId: string | null })[]>`
      SELECT e.id, e.betreff, e.von, e.datum, e."wohnobjektId", e."wohnungId", e."mietverhaeltnisId", e."abrechnungId",
        e."hausverwaltungId", t.rang, ${auszug(Prisma.sql`e.text`, k.text)} AS auszug
      FROM (
        SELECT e.id, ts_rank(${EMAIL_VEKTOR}, ${tsquery(k.text)}) AS rang
        FROM "Email" e
        WHERE ${EMAIL_VEKTOR} @@ ${tsquery(k.text)} ${ortSpaltenImBereich("e", k.bereich)} ${k.sicht ? ortOderEigenePost("e", k.sicht, false) : leer}
        ORDER BY rang DESC, e.datum DESC, e.id
        LIMIT ${k.zeilen}
      ) t JOIN "Email" e ON e.id = t.id
      ORDER BY t.rang DESC, e.datum DESC, e.id`;
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.betreff || "(ohne Betreff)",
      untertitel: z.von,
      auszug: z.auszug,
      datum: z.datum,
      rang: Number(z.rang),
      ort: ortAus(z),
      link: `/postfach/${z.id}`,
    }));
  },
};

/** Kennzeichen für Kaufkandidaten und verworfene Objekte (Bestand ohne Kennzeichen). */
function statusMarke(status: string): string | null {
  if (status === "BESTAND") return null;
  return status === "VERWORFEN" ? "Verworfen" : `Kaufkandidat: ${STATUS_BEZEICHNUNG[status as ObjektStatus] ?? status}`;
}

const wohnobjekte: SuchQuelle = {
  name: "wohnobjekte",
  bezeichnung: "Wohnobjekte",
  async suche(k) {
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND ${inListe(raw("w.id"), b.wohnobjekte)}`,
      (s) => Prisma.sql`AND ${inListe(raw("w.id"), s.huellen)}`,
    );
    const zeilen = await einfacheAbfrage<{ name: string; strasse: string; plz: string; ort: string; status: string }>(
      k,
      `concat_ws(' ', w.name, w.strasse, w.plz, w.ort)`,
      "w.name",
      (bedingung, rang) => Prisma.sql`
        SELECT w.id, w.name, w.strasse, w.plz, w.ort, w.status::text AS status, w."geaendertAm" AS datum, ${rang} AS rang
        FROM "Wohnobjekt" w WHERE ${bedingung} ${imBereich}
        ORDER BY rang DESC, datum DESC, w.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.name,
      // Paket „kaufrechner“: Kaufkandidaten und verworfene Objekte sind gekennzeichnet.
      untertitel: [statusMarke(z.status), `${z.strasse}, ${z.plz} ${z.ort}`].filter(Boolean).join(" · "),
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: null,
      link: `/wohnobjekte/${z.id}`,
      nachrangig: z.status !== "BESTAND",
    }));
  },
};

const wohnungen: SuchQuelle = {
  name: "wohnungen",
  bezeichnung: "Einheiten",
  async suche(k) {
    const imBereich = imBereichUndSicht(k, (b) => Prisma.sql`AND ${inListe(raw("w.id"), b.wohnungen)}`);
    const zeilen = await einfacheAbfrage<{ bezeichnung: string; lage: string | null; wohnobjektId: string; art: string; status: string }>(
      k,
      // Paket „suche“: auch „we1“ ohne Leerzeichen und „Lindenhof WE 1“ mit dem Namen des Objekts
      `concat_ws(' ', w.bezeichnung, w.lage, replace(w.bezeichnung, ' ', ''), (SELECT n.name FROM "Wohnobjekt" n WHERE n.id = w."wohnobjektId"))`,
      "w.bezeichnung",
      (bedingung, rang) => Prisma.sql`
        SELECT w.id, w.bezeichnung, w.lage, w."wohnobjektId", w.art::text AS art,
          (SELECT o.status::text FROM "Wohnobjekt" o WHERE o.id = w."wohnobjektId") AS status, w."geaendertAm" AS datum, ${rang} AS rang
        FROM "Wohnung" w WHERE ${bedingung} ${imBereich}
        ORDER BY rang DESC, datum DESC, w.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.bezeichnung,
      // Art der Einheit vor der Lage (Paket „Häuser“), z. B. „Haus“ oder „Stellplatz · Tiefgarage“
      untertitel: [statusMarke(z.status), einheitText(z.art), z.lage].filter(Boolean).join(" · "),
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: { art: "wohnobjekt" as const, id: z.wohnobjektId },
      link: `/wohnungen/${z.id}`,
      nachrangig: z.status !== "BESTAND",
    }));
  },
};

const mieter: SuchQuelle = {
  name: "mieter",
  bezeichnung: "Mieter",
  async suche(k) {
    const imBereich = imBereichUndSicht(k, (b) => Prisma.sql`AND ${inListe(raw(`m."mietverhaeltnisId"`), b.mietverhaeltnisse)}`);
    const zeilen = await einfacheAbfrage<{ name: string; email: string | null; mietverhaeltnisId: string }>(
      k,
      `concat_ws(' ', m.name, m.email)`,
      "m.name",
      (bedingung, rang) => Prisma.sql`
        SELECT m.id, m.name, m.email, m."mietverhaeltnisId", m."geaendertAm" AS datum, ${rang} AS rang
        FROM "Mieter" m WHERE ${bedingung} ${imBereich}
        ORDER BY rang DESC, datum DESC, m.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.name,
      untertitel: z.email,
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: { art: "mietverhaeltnis" as const, id: z.mietverhaeltnisId },
      link: `/mietverhaeltnisse/${z.mietverhaeltnisId}`,
    }));
  },
};

const kontakte: SuchQuelle = {
  name: "kontakte",
  bezeichnung: "Kontakte",
  async suche(k) {
    const amObjekt = (ids: string[]) => Prisma.sql`EXISTS (SELECT 1 FROM "KontaktObjekt" o WHERE o."kontaktId" = k.id AND ${inListe(raw(`o."wohnobjektId"`), ids)})`;
    // Genannt wird ein Objekt, das im Filter und in der Sicht liegt (bei mehreren das zuerst zugeordnete).
    const sichtbar = k.sicht ? Prisma.sql`AND ${inListe(raw(`o."wohnobjektId"`), k.sicht.huellen)}` : leer;
    const gefiltert = k.bereich?.wohnobjekte.length ? Prisma.sql`AND ${inListe(raw(`o."wohnobjektId"`), k.bereich.wohnobjekte)}` : leer;
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND (${amObjekt(b.wohnobjekte)} OR ${inListe(raw(`k."mietverhaeltnisId"`), b.mietverhaeltnisse)})`,
      // Kontakte am Objekt gehören zur Hülle; allgemeine sieht jede Person der Verwaltung (wie `kontaktBedingung`)
      (s) =>
        Prisma.sql`AND (${amObjekt(s.huellen)} OR ${inListe(raw(`k."mietverhaeltnisId"`), s.mietverhaeltnisse)} OR k."fuerAlleObjekte")`,
    );
    const zeilen = await einfacheAbfrage<{ name: string; firma: string | null; email: string | null; rolle: KontaktRolle; wohnobjektId: string | null; mietverhaeltnisId: string | null }>(
      k,
      `concat_ws(' ', k.name, k.firma, k.email)`,
      `coalesce(nullif(k.name, ''), k.firma)`,
      (bedingung, rang) => Prisma.sql`
        SELECT k.id, k.name, k.firma, k.email, k.rolle::text AS rolle, k."mietverhaeltnisId",
          (SELECT o."wohnobjektId" FROM "KontaktObjekt" o WHERE o."kontaktId" = k.id ${sichtbar} ${gefiltert} ORDER BY o."erstelltAm", o."wohnobjektId" LIMIT 1) AS "wohnobjektId",
          k."geaendertAm" AS datum, ${rang} AS rang
        FROM "Kontakt" k WHERE ${bedingung} ${imBereich}
        ORDER BY rang DESC, datum DESC, k.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => {
      const ort = ortAus(z);
      return {
        id: z.id,
        titel: z.name || z.firma || "Kontakt",
        untertitel: [z.name ? z.firma : null, KONTAKT_ROLLE_BEZEICHNUNG[z.rolle] ?? z.rolle, z.email].filter(Boolean).join(" · ") || null,
        auszug: null,
        datum: z.datum,
        rang: Number(z.rang),
        ort,
        link: `/kontakte/${z.id}`,
      };
    });
  },
};

const hausverwaltungen: SuchQuelle = {
  name: "hausverwaltungen",
  bezeichnung: "Hausverwaltungen",
  async suche(k) {
    const imBereich = imBereichUndSicht(k, (b) => Prisma.sql`AND ${inListe(raw("h.id"), b.hausverwaltungen)}`);
    const zeilen = await einfacheAbfrage<{ name: string; email: string | null }>(k, `h.name`, "h.name", (bedingung, rang) => Prisma.sql`
      SELECT h.id, h.name, h.email, h."geaendertAm" AS datum, ${rang} AS rang
      FROM "Hausverwaltung" h WHERE ${bedingung} ${imBereich}
      ORDER BY rang DESC, datum DESC, h.id LIMIT ${k.zeilen}`);
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.name,
      untertitel: z.email,
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: null,
      link: `/hausverwaltungen/${z.id}`,
    }));
  },
};

/** Art als Wörter, damit „Hausgeld“, „Nebenkosten“ und „Betriebskosten“ treffen. */
const ART_TEXT = `CASE a.art WHEN 'HAUSGELD' THEN 'Hausgeld Hausgeldabrechnung' ELSE 'Nebenkosten Nebenkostenabrechnung Betriebskosten' END`;

const abrechnungen: SuchQuelle = {
  name: "abrechnungen",
  bezeichnung: "Abrechnungen",
  async suche(k) {
    const imBereich = imBereichUndSicht(k, (b) => Prisma.sql`AND ${inListe(raw("a.id"), b.abrechnungen)}`);
    const ausdruck = `concat_ws(' ', ${ART_TEXT}, a.jahr::text, p.bez)`;
    const titel = `(CASE a.art WHEN 'HAUSGELD' THEN 'Hausgeld ' ELSE 'Nebenkosten ' END || a.jahr::text)`;
    const zeilen = await einfacheAbfrage<{ art: string; jahr: number; status: string; wohnungId: string; mietverhaeltnisId: string | null; auszug: string | null }>(
      k,
      ausdruck,
      titel,
      (bedingung, rang) => Prisma.sql`
        SELECT a.id, a.art::text AS art, a.jahr, a.status::text AS status, a."wohnungId", a."mietverhaeltnisId",
          a."zeitraumBis" AS datum, ${rang} AS rang, ${auszug(Prisma.sql`coalesce(p.bez, '')`, k.text)} AS auszug
        FROM "Abrechnung" a
        LEFT JOIN LATERAL (
          SELECT string_agg(x.bezeichnung, ' · ' ORDER BY x.reihenfolge, x."erstelltAm") AS bez
          FROM "Abrechnungsposten" x WHERE x."abrechnungId" = a.id
        ) p ON true
        WHERE ${bedingung} ${imBereich}
        ORDER BY rang DESC, datum DESC, a.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: `${z.art === "HAUSGELD" ? "Hausgeld" : "Nebenkosten"} ${z.jahr}`,
      untertitel: STATUS_TEXT[z.status] ?? z.status,
      auszug: z.auszug,
      datum: z.datum,
      rang: Number(z.rang),
      ort: z.mietverhaeltnisId ? { art: "mietverhaeltnis" as const, id: z.mietverhaeltnisId } : { art: "wohnung" as const, id: z.wohnungId },
      link: `/abrechnungen/${z.id}`,
    }));
  },
};

const STATUS_TEXT: Record<string, string> = { ENTWURF: "Entwurf", ERHALTEN: "Erhalten", VERSENDET: "Versendet", ERLEDIGT: "Erledigt" };

const buchungen: SuchQuelle = {
  name: "buchungen",
  bezeichnung: "Buchungen",
  async suche(k) {
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND (${inListe(raw(`b."wohnobjektId"`), b.wohnobjekte)} OR ${inListe(raw(`b."wohnungId"`), b.wohnungen)}
          OR ${inListe(raw(`b."mietverhaeltnisId"`), b.mietverhaeltnisse)})`,
    );
    const zeilen = await einfacheAbfrage<{ beschreibung: string; art: string; kategorie: string; betragCent: number; wohnobjektId: string | null; wohnungId: string | null }>(
      k,
      `coalesce(b.beschreibung, '')`,
      "b.beschreibung",
      (bedingung, rang) => Prisma.sql`
        SELECT b.id, b.beschreibung, b.art::text AS art, b.kategorie::text AS kategorie, b."betragCent", b."wohnobjektId",
          b."wohnungId", b.datum, ${rang} AS rang
        FROM "Buchung" b WHERE b.beschreibung IS NOT NULL AND ${bedingung} ${imBereich}
        ORDER BY rang DESC, b.datum DESC, b.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => {
      const ort: OrtVerweis | null = z.wohnungId ? { art: "wohnung", id: z.wohnungId } : z.wohnobjektId ? { art: "wohnobjekt", id: z.wohnobjektId } : null;
      const p = new URLSearchParams({ reiter: "buchungen" });
      if (z.datum) p.set("jahr", String(z.datum.getUTCFullYear()));
      if (ort) p.set("ort", `${ort.art}:${ort.id}`);
      return {
        id: z.id,
        titel: z.beschreibung,
        untertitel: `${z.art === "EINNAHME" ? "Einnahme" : "Ausgabe"} · ${KATEGORIE_BEZEICHNUNG[z.kategorie as BuchungsKategorie] ?? z.kategorie} · ${formatiereEuro(z.betragCent)}`,
        auszug: null,
        datum: z.datum,
        rang: Number(z.rang),
        ort,
        link: `/finanzen?${p.toString()}`,
      };
    });
  },
};

/** Alle Quellen: zuerst die Ziele (Reihenfolge wie `ZIEL_QUELLEN`), dann die Texte. Je Eingabe ordnet `ordneGruppen` (src/lib/such-rang.ts). */
export const QUELLEN: readonly SuchQuelle[] = [
  wohnungen,
  wohnobjekte,
  mieter,
  interessenten,
  kontakte,
  hausverwaltungen,
  eigentuemer,
  dokumente,
  emails,
  abrechnungen,
  buchungen,
  aufgaben,
  vertraege,
  wissen,
];

/** Namen und Bezeichnungen (für Filter in Oberfläche, REST und MCP). */
export const QUELLEN_INFO = QUELLEN.map(({ name, bezeichnung }) => ({ name, bezeichnung }));
