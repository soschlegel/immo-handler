// Stichtagsprüfungen einer Abrechnung laden (Paket „stichtage“): ergänzt je Posten die Bestätigungen an seiner Quelle (Posten der
// Hausgeldabrechnung bzw. der Hauskosten); Regeln in src/lib/nebenkosten/stichtage.ts. Nur innerhalb der Dienste; Rechte prüft der Aufrufer.

import { regelnFuer, stichtagsFunde, type StichtagsFund, type StichtagsPosten } from "@/lib/nebenkosten/stichtage";
import type { db, Tx } from "@/server/db";

type Posten = StichtagsPosten & { grundlagePostenId: string | null; hauskostenpostenId: string | null };

export async function ladeStichtagsFunde(client: Tx | typeof db, a: { zeitraumVon: Date; zeitraumBis: Date; posten: readonly Posten[] }): Promise<StichtagsFund[]> {
  const zeitraum = { von: a.zeitraumVon, bis: a.zeitraumBis };
  const betroffen = a.posten.filter((p) => p.umlagefaehig && regelnFuer(p).length > 0);
  // Ohne betroffenen Posten keine Abfrage (Normalfall).
  if (stichtagsFunde(betroffen, zeitraum).length === 0) return [];
  const ids = (feld: "grundlagePostenId" | "hauskostenpostenId") => betroffen.map((p) => p[feld]).filter((x): x is string => x !== null);
  const auswahl = { id: true, stichtagBestaetigt: true } as const;
  const grundlage = ids("grundlagePostenId").length ? await client.abrechnungsposten.findMany({ where: { id: { in: ids("grundlagePostenId") } }, select: auswahl }) : [];
  const haus = ids("hauskostenpostenId").length ? await client.hauskostenposten.findMany({ where: { id: { in: ids("hauskostenpostenId") } }, select: auswahl }) : [];
  const quelle = new Map([...grundlage, ...haus].map((q) => [q.id, q.stichtagBestaetigt]));
  return stichtagsFunde(
    betroffen.map((p) => ({ ...p, quelleBestaetigt: quelle.get(p.grundlagePostenId ?? p.hauskostenpostenId ?? "") ?? [] })),
    zeitraum,
  );
}
