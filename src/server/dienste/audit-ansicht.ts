// AuditLog lesen (nur ADMIN über die Web-Sitzung). Kein Ändern, kein Löschen.

import { verlangeVerwalten } from "@/server/access/pruefen";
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

/** Objektarten mit eigener Seite: Pfad und Prüfung, welche Ids es noch gibt. */
const SEITEN: Record<string, { pfad: string; vorhanden: (ids: string[]) => Promise<{ id: string }[]> }> = {
  Hausverwaltung: {
    pfad: "/hausverwaltungen",
    vorhanden: (ids) => db.hausverwaltung.findMany({ where: { id: { in: ids } }, select: { id: true } }),
  },
  Wohnobjekt: {
    pfad: "/wohnobjekte",
    vorhanden: (ids) => db.wohnobjekt.findMany({ where: { id: { in: ids } }, select: { id: true } }),
  },
  Wohnung: {
    pfad: "/wohnungen",
    vorhanden: (ids) => db.wohnung.findMany({ where: { id: { in: ids } }, select: { id: true } }),
  },
  Mietverhaeltnis: {
    pfad: "/mietverhaeltnisse",
    vorhanden: (ids) => db.mietverhaeltnis.findMany({ where: { id: { in: ids } }, select: { id: true } }),
  },
};

export interface AuditZeile {
  id: string;
  zeitpunkt: Date;
  person: { id: string; anzeige: string } | null;
  kanal: "WEB" | "KEY";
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

/** Neueste zuerst, 50 je Seite; Filter aus den Suchparametern (`von`, `bis`, `person`, `kanal`, `objektArt`, `aktion`, `seite`). */
export async function listeAuditLog(akteur: Akteur, parameter: Suchparameter): Promise<AuditSeite> {
  verlangeVerwalten(akteur);
  const filter = leseAuditFilter(parameter);
  const where = auditBedingung(filter);
  const [gesamt, nutzer, arten, aktionen] = await Promise.all([
    db.auditLog.count({ where }),
    db.user.findMany({ select: { id: true, name: true, email: true }, orderBy: { email: "asc" } }),
    db.auditLog.findMany({ distinct: ["objektArt"], select: { objektArt: true }, orderBy: { objektArt: "asc" } }),
    db.auditLog.findMany({ distinct: ["aktion"], select: { aktion: true }, orderBy: { aktion: "asc" } }),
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
  const vorhanden = new Set<string>();
  await Promise.all(
    Object.entries(SEITEN).map(async ([art, s]) => {
      const ids = [...new Set(roh.filter((r) => r.objektArt === art).map((r) => r.objektId))];
      if (ids.length === 0) return;
      for (const { id } of await s.vorhanden(ids)) vorhanden.add(`${art}:${id}`);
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
      link: vorhanden.has(`${r.objektArt}:${r.objektId}`) ? `${SEITEN[r.objektArt].pfad}/${r.objektId}` : null,
      details: detailZeilen(r.details),
    })),
    optionen: {
      personen: nutzer.map((n) => ({ id: n.id, anzeige: anzeige.get(n.id)! })),
      objektArten: arten.map((a) => a.objektArt),
      aktionen: aktionen.map((a) => a.aktion),
    },
  };
}
