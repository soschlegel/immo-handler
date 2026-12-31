// AuditLog lesen (nur ADMIN über die Web-Sitzung). Kein Ändern, kein Löschen.

import { verlangeVerwalten } from "@/server/access/pruefen";
import { einheitReiterHref, type EinheitReiter } from "@/lib/einheit-reiter";
import { mvAbschnittHref, type MvAbschnitt } from "@/lib/mietverhaeltnis-reiter";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import {
  auditBedingung,
  AUDIT_SEITENGROESSE,
  detailZeilen,
  leseAuditFilter,
  type AuditFilter,
  type DetailZeile,
  type Suchparameter,
} from "./audit-filter";

/** Liefert je noch vorhandener Id den Link zur Seite des Objekts. */
type LinkFinder = (ids: string[]) => Promise<Map<string, string>>;

const wo = (ids: string[]) => ({ where: { id: { in: ids } } });

/** Link auf die eigene Seite `pfad/id`. */
function eigeneSeite(pfad: string, finde: (ids: string[]) => Promise<{ id: string }[]>): LinkFinder {
  return async (ids) => new Map((await finde(ids)).map(({ id }) => [id, `${pfad}/${id}`]));
}

/** Link auf eine Sammelseite (z. B. `/vertraege`), wenn es das Objekt noch gibt. */
function sammelSeite(pfad: string, finde: (ids: string[]) => Promise<{ id: string }[]>): LinkFinder {
  return async (ids) => new Map((await finde(ids)).map(({ id }) => [id, pfad]));
}

/** Seite des Orts: Mietverhältnis vor Wohnung vor Wohnobjekt. */
function ortSeite(o: { mietverhaeltnisId?: string | null; wohnungId?: string | null; wohnobjektId?: string | null }, reiter: EinheitReiter = "uebersicht") {
  if (o.mietverhaeltnisId) return `/mietverhaeltnisse/${o.mietverhaeltnisId}`;
  if (o.wohnungId) return einheitReiterHref(o.wohnungId, reiter);
  if (o.wohnobjektId) return `/wohnobjekte/${o.wohnobjektId}`;
  return null;
}

const nurId = { select: { id: true } } as const;

/** Abschnitt am Mietverhältnis; die Id ist die des Mietverhältnisses. */
function amMietverhaeltnis(abschnitt: MvAbschnitt): LinkFinder {
  return async (ids) => new Map((await db.mietverhaeltnis.findMany({ ...wo(ids), ...nurId })).map(({ id }) => [id, mvAbschnittHref(id, abschnitt)]));
}

/** Objektarten mit einer Seite: eigene Seite, Seite ihres Orts oder Sammelseite. Andere Arten bleiben ohne Link. */
export const AUDIT_LINKS: Record<string, LinkFinder> = {
  Hausverwaltung: eigeneSeite("/hausverwaltungen", (ids) => db.hausverwaltung.findMany({ ...wo(ids), ...nurId })),
  Wohnobjekt: eigeneSeite("/wohnobjekte", (ids) => db.wohnobjekt.findMany({ ...wo(ids), ...nurId })),
  Wohnung: eigeneSeite("/wohnungen", (ids) => db.wohnung.findMany({ ...wo(ids), ...nurId })),
  Mietverhaeltnis: eigeneSeite("/mietverhaeltnisse", (ids) => db.mietverhaeltnis.findMany({ ...wo(ids), ...nurId })),
  Dokument: eigeneSeite("/dokumente", (ids) => db.dokument.findMany({ ...wo(ids), ...nurId })),
  Abrechnung: eigeneSeite("/abrechnungen", (ids) => db.abrechnung.findMany({ ...wo(ids), ...nurId })),
  Email: eigeneSeite("/postfach", (ids) => db.email.findMany({ ...wo(ids), ...nurId })),
  Schaden: eigeneSeite("/schaeden", (ids) => db.schaden.findMany({ ...wo(ids), ...nurId })),
  // Schreiben am Mietverhältnis (Paket „interessenten“): Id ist die des Mietverhältnisses
  Wohnungsgeberbestaetigung: amMietverhaeltnis("wohnungsgeber"),
  Auszugsbestaetigung: amMietverhaeltnis("wohnungsgeber"),
  Selbstauskunft: amMietverhaeltnis("dokumente"),
  Neuvermietung: eigeneSeite("/neuvermietungen", (ids) => db.neuvermietung.findMany({ ...wo(ids), ...nurId })),
  Interessent: eigeneSeite("/interessenten", (ids) => db.interessent.findMany({ ...wo(ids), ...nurId })),
  Aufgabe: eigeneSeite("/aufgaben", (ids) => db.aufgabe.findMany({ ...wo(ids), ...nurId })),
  Vertrag: sammelSeite("/vertraege", (ids) => db.vertrag.findMany({ ...wo(ids), ...nurId })),
  Darlehen: sammelSeite("/finanzen?reiter=darlehen", (ids) => db.darlehen.findMany({ ...wo(ids), ...nurId })),
  Grundsteuer: sammelSeite("/finanzen?reiter=grundsteuer", (ids) => db.grundsteuer.findMany({ ...wo(ids), ...nurId })),
  Buchung: sammelSeite("/finanzen?reiter=buchungen", (ids) => db.buchung.findMany({ ...wo(ids), ...nurId })),
  // Export der Jahresmappe (Paket „belege“): Id ist „gesamt“ oder die eines Wohnobjekts bzw. einer Einheit
  Belegmappe: async (ids) => new Map(ids.map((id) => [id, "/belege"])),
  // PDF einer Auswertung (Paket „auswertungen“): Id ist das Thema
  Auswertung: async (ids) => new Map(ids.map((id) => [id, `/auswertungen?reiter=${id}`])),
  EmailRegel: sammelSeite("/postfach/regeln", (ids) => db.emailRegel.findMany({ ...wo(ids), ...nurId })),
  Kontakt: eigeneSeite("/kontakte", (ids) => db.kontakt.findMany({ ...wo(ids), ...nurId })),
  // Paket „unterschrift“: Id ist die des Eigentümers
  Unterschriftsbild: eigeneSeite("/eigentuemer", (ids) => db.eigentuemer.findMany({ ...wo(ids), ...nurId })),
  // Paket „Exposé“: Angaben am Reiter „Exposé“ der Einheit, Energieausweis an seinem Gebäude.
  Expose: async (ids) => {
    const e = await db.expose.findMany({ ...wo(ids), select: { id: true, wohnungId: true } });
    return new Map(e.map((x) => [x.id, einheitReiterHref(x.wohnungId, "expose")]));
  },
  Energieausweis: async (ids) => {
    const e = await db.energieausweis.findMany({ ...wo(ids), select: { id: true, wohnobjektId: true, wohnungId: true } });
    return new Map(e.flatMap((x) => (ortSeite(x, "expose") ? [[x.id, ortSeite(x, "expose")!] as const] : [])));
  },
  Mieter: async (ids) => {
    const m = await db.mieter.findMany({ ...wo(ids), select: { id: true, mietverhaeltnisId: true } });
    return new Map(m.map((x) => [x.id, `/mietverhaeltnisse/${x.mietverhaeltnisId}`]));
  },
};

export interface AuditZeile {
  id: string;
  zeitpunkt: Date;
  person: { id: string; anzeige: string } | null;
  kanal: "WEB" | "KEY" | "SYSTEM";
  keyPraefix: string | null;
  aktion: string;
  objektArt: string;
  objektId: string;
  /** Link zur Seite des Objekts, wenn es das Objekt noch gibt. */
  link: string | null;
  details: DetailZeile[];
}

export interface AuditSeite {
  filter: AuditFilter;
  eintraege: AuditZeile[];
  gesamt: number;
  seiten: number;
  optionen: {
    personen: { id: string; anzeige: string }[];
    objektArten: string[];
    aktionen: string[];
  };
}

/**
 * Auswahl für die Filter (vorkommende Objektarten und Aktionen): zwei `distinct` über die ganze Tabelle sind teuer und
 * ändern sich selten – je Prozess 5 Minuten gemerkt. Neue Arten erscheinen darum mit bis zu 5 Minuten Verzug im Filter.
 */
const AUSWAHL_MERKEN_MS = 5 * 60 * 1000;
let auswahlGemerkt: { bis: number; werte: Promise<{ objektArten: string[]; aktionen: string[] }> } | null = null;

function filterAuswahl(): Promise<{ objektArten: string[]; aktionen: string[] }> {
  const jetzt = Date.now();
  if (auswahlGemerkt && jetzt < auswahlGemerkt.bis) return auswahlGemerkt.werte;
  const werte = Promise.all([
    db.auditLog.findMany({ distinct: ["objektArt"], select: { objektArt: true }, orderBy: { objektArt: "asc" } }),
    db.auditLog.findMany({ distinct: ["aktion"], select: { aktion: true }, orderBy: { aktion: "asc" } }),
  ]).then(([arten, aktionen]) => ({ objektArten: arten.map((a) => a.objektArt), aktionen: aktionen.map((a) => a.aktion) }));
  const eintrag = { bis: jetzt + AUSWAHL_MERKEN_MS, werte };
  auswahlGemerkt = eintrag;
  // Fehlgeschlagen: nicht merken
  werte.catch(() => {
    if (auswahlGemerkt === eintrag) auswahlGemerkt = null;
  });
  return werte;
}

/** Nur für Tests: gemerkte Auswahl vergessen. */
export function vergissFilterAuswahl(): void {
  auswahlGemerkt = null;
}

/** Neueste zuerst, 50 je Seite; Filter aus den Suchparametern (`von`, `bis`, `person`, `kanal`, `objektArt`, `aktion`, `seite`). */
export async function listeAuditLog(akteur: Akteur, parameter: Suchparameter): Promise<AuditSeite> {
  verlangeVerwalten(akteur);
  const filter = leseAuditFilter(parameter);
  const where = auditBedingung(filter);
  const [gesamt, nutzer, auswahl] = await Promise.all([
    db.auditLog.count({ where }),
    db.user.findMany({ select: { id: true, name: true, email: true }, orderBy: { email: "asc" } }),
    filterAuswahl(),
  ]);
  const seiten = Math.max(1, Math.ceil(gesamt / AUDIT_SEITENGROESSE));
  const seite = Math.min(filter.seite, seiten);
  const roh = await db.auditLog.findMany({
    where,
    orderBy: [{ zeitpunkt: "desc" }, { id: "desc" }],
    skip: (seite - 1) * AUDIT_SEITENGROESSE,
    take: AUDIT_SEITENGROESSE,
  });

  const anzeige = new Map(nutzer.map((n) => [n.id, n.name ? `${n.name} (${n.email})` : n.email]));
  const links = new Map<string, string>();
  await Promise.all(
    Object.entries(AUDIT_LINKS).map(async ([art, finde]) => {
      const ids = [...new Set(roh.filter((r) => r.objektArt === art).map((r) => r.objektId))];
      if (ids.length === 0) return;
      for (const [id, link] of await finde(ids)) links.set(`${art}:${id}`, link);
    }),
  );

  return {
    filter: { ...filter, seite },
    gesamt,
    seiten,
    eintraege: roh.map((r) => ({
      id: r.id,
      zeitpunkt: r.zeitpunkt,
      person: r.nutzerId ? { id: r.nutzerId, anzeige: anzeige.get(r.nutzerId) ?? "Unbekannte Person" } : null,
      kanal: r.kanal,
      keyPraefix: r.keyPraefix,
      aktion: r.aktion,
      objektArt: r.objektArt,
      objektId: r.objektId,
      link: links.get(`${r.objektArt}:${r.objektId}`) ?? null,
      details: detailZeilen(r.details),
    })),
    optionen: {
      personen: nutzer.map((n) => ({ id: n.id, anzeige: anzeige.get(n.id)! })),
      objektArten: auswahl.objektArten,
      aktionen: auswahl.aktionen,
    },
  };
}
