// Buchungen zum Verknüpfen auswählen (Paket „abgleich“, Seite „Mit Buchungen verknüpfen“): alle Buchungen derselben Richtung mit
// Rest an Orten, die die Person ändern darf, gefiltert nach Ort, Kategorie, Jahr und Suche (Beschreibung oder Betrag). Nur
// lesen; verknüpft wird über `verknuepfeKontoumsatz` (`kontoabgleich-pruefliste.ts`). REST und MCP nehmen dafür liste_buchungen
// (`kontoabgleich.restCent`).

import type { Prisma } from "@/generated/prisma/client";
import { istBuchungsKategorie } from "@/lib/finanzen";
import { leseEuro } from "@/lib/geld";
import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { BUCHUNG_FELDER, buchungAnzeige, type VorhandeneBuchung } from "@/server/kontoabgleich/anzeige";
import { verknuepftJe } from "@/server/kontoabgleich/anteile";
import { jahrBereich } from "./buchung-filter";
import { UMSATZ_UNBEKANNT } from "./kontoabgleich-pruefliste";

export const AUSWAHL_SEITE = 50;

export interface AuswahlFilter {
  /** „wohnung:id“ bzw. „wohnobjekt:id“ */
  ort?: string;
  kategorie?: string;
  jahr?: number;
  suche?: string;
}

export interface BuchungsAuswahl {
  eintraege: VorhandeneBuchung[];
  gesamt: number;
}

/** Buchungen mit Rest zum Umsatz (neueste zuerst, höchstens `AUSWAHL_SEITE`; `gesamt` nennt alle Treffer). */
export async function waehlbareBuchungen(akteur: Akteur, umsatzId: string, f: AuswahlFilter = {}): Promise<BuchungsAuswahl> {
  verlangeSchreiben(akteur);
  const u = await db.kontoumsatz.findFirst({ where: { id: umsatzId, nutzerId: akteur.nutzer.id }, select: { betragCent: true } });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  // ausgeschöpfte Buchungen weglassen: Prisma kann eine Summe nicht mit einer Spalte vergleichen, deshalb vorab die Ids der
  // teilweise verknüpften mit Rest (wenige); alle ohne Anteil haben ihren vollen Rest
  const teilweise = await db.$queryRaw<{ id: string }[]>`
    SELECT b."id" FROM "Buchung" b JOIN "KontoumsatzAnteil" a ON a."buchungId" = b."id" GROUP BY b."id" HAVING SUM(a."betragCent") < b."betragCent"`;
  const [art, id] = (f.ort ?? "").split(":");
  const text = f.suche?.trim().slice(0, 100) ?? "";
  const cent = text ? leseEuro(text) : null;
  const bedingungen: Prisma.BuchungWhereInput[] = [
    BESTAND_OBJEKT_ODER_WOHNUNG,
    { OR: [{ kontoAnteile: { none: {} } }, { id: { in: teilweise.map((x) => x.id) } }] },
    ...(text ? [{ OR: [{ beschreibung: { contains: text, mode: "insensitive" as const } }, ...(cent !== null ? [{ betragCent: cent }] : [])] }] : []),
  ];
  const where = undBereich<Prisma.BuchungWhereInput>(
    {
      art: u.betragCent > 0 ? "EINNAHME" : "AUSGABE",
      ...(art === "wohnung" && id ? { wohnungId: id } : art === "wohnobjekt" && id ? { wohnobjektId: id, wohnungId: null } : {}),
      ...(istBuchungsKategorie(f.kategorie) ? { kategorie: f.kategorie } : {}),
      ...(f.jahr && f.jahr >= 1900 && f.jahr <= 2200 ? { datum: jahrBereich(f.jahr) } : {}),
      AND: bedingungen,
    },
    objektOderWohnungBedingung(await ladeSicht(akteur), "aendern"),
  );
  const gesamt = await db.buchung.count({ where });
  const liste = await db.buchung.findMany({ where, select: BUCHUNG_FELDER, orderBy: [{ datum: "desc" }, { id: "asc" }], take: AUSWAHL_SEITE });
  const verknuepft = await verknuepftJe(db, liste.map((b) => b.id));
  return { gesamt, eintraege: liste.map((b) => buchungAnzeige(b, verknuepft.get(b.id) ?? 0)) };
}
