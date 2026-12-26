// Übersicht der Einladungslinks (Paket „interessenten“): alle derzeit gültigen über alle Einheiten der Person, auf Wunsch auch die der
// letzten 30 Tage. Nur Tatsachen über den Link: nie Token, PIN oder Eingaben – der Link selbst lässt sich nicht wieder anzeigen.
// Rechte wie bei den Interessenten: lesen ab VIEWER an Einheiten im Bereich, Mieter nie. Aktionen: interessenten-links.ts.

import type { Prisma } from "@/generated/prisma/client";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { phaseErlaubt } from "@/lib/interessenten/regeln";
import { db } from "@/server/db";
import { verlangeFinanzOrt } from "./finanz-ort";
import { darfPruefung } from "./interessenten";
import { linkBedingung, type LinkFilter } from "./interessenten-filter";
import { UNBEKANNT_LINK } from "./interessenten-links";
import { seitenLage } from "./blatt";

const PRO_SEITE = 50;

const ZEILE = {
  id: true,
  wohnungId: true,
  interessentId: true,
  neuvermietungId: true,
  neuvermietung: { select: { begonnenAm: true, abgeschlossenAm: true } },
  phase: true,
  laeuftAbAm: true,
  widerrufenAm: true,
  angabenAm: true,
  angabenFassung: true,
  /** nur um „mit PIN“ zu bestimmen; verlässt diese Datei nicht */
  pinHash: true,
  pinFehlversuche: true,
  pinGesperrtAm: true,
  zuletztGeoeffnetAm: true,
  erstelltVonId: true,
  erstelltAm: true,
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  interessent: { select: { stand: true, personen: { select: { vorname: true, name: true }, orderBy: { reihenfolge: "asc" } } } },
  _count: { select: { interessenten: true, unterlagen: true } },
} satisfies Prisma.InteressentLinkSelect;
type Zeile = Prisma.InteressentLinkGetPayload<{ select: typeof ZEILE }>;

export type LinkStatus = "gueltig" | "abgelaufen" | "widerrufen" | "beendet";

function statusVon(l: Zeile, jetzt: Date): LinkStatus {
  if (l.widerrufenAm) return "widerrufen";
  if (l.laeuftAbAm.getTime() <= jetzt.getTime()) return "abgelaufen";
  return l.interessent && !phaseErlaubt(l.phase, l.interessent.stand) ? "beendet" : "gueltig";
}

async function ergaenze(akteur: Akteur, zeilen: Zeile[], jetzt: Date) {
  const nutzerIds = [...new Set(zeilen.flatMap((l) => l.erstelltVonId ?? []))];
  const namen = new Map(nutzerIds.length ? (await db.user.findMany({ where: { id: { in: nutzerIds } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]) : []);
  const darf = new Map<string, boolean>();
  for (const w of new Set(zeilen.map((l) => l.wohnungId))) darf.set(w, await darfPruefung(akteur, w));
  return zeilen.map(({ pinHash, erstelltVonId, interessent, _count, angabenFassung, ...l }) => ({
    ...l,
    status: statusVon({ pinHash, erstelltVonId, interessent, _count, angabenFassung, ...l }, jetzt),
    personen: interessent?.personen ?? [],
    erstelltVon: (erstelltVonId && namen.get(erstelltVonId)) || null,
    mitPin: pinHash !== null,
    /** persönlicher Link: gespeicherte Fassungen; offener Link: eingegangene Anfragen (ohne inzwischen gelöschte) */
    speicherungen: l.interessentId ? angabenFassung : _count.interessenten,
    nachweise: _count.unterlagen,
    /** widerrufen, entsperren, neue PIN (nur Web-Oberfläche, ab EDITOR an dieser Einheit) */
    darfAendern: darf.get(l.wohnungId) === true,
  }));
}

export async function listeEinladungslinks(akteur: Akteur, f: LinkFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await verlangeFinanzOrt(akteur, f.ort, "lesen");
  const jetzt = new Date();
  const where = undBereich<Prisma.InteressentLinkWhereInput>({ AND: [linkBedingung(f, jetzt), f.ort ? {} : BESTAND_AN_WOHNUNG] }, anWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.interessentLink.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const zeilen = await db.interessentLink.findMany({ where, select: ZEILE, orderBy: [{ laeuftAbAm: f.auchBeendete ? "desc" : "asc" }, { id: "asc" }], skip: ab, take: proSeite });
  return { eintraege: await ergaenze(akteur, zeilen, jetzt), gesamt, seite, seiten, ab, proSeite };
}
export type LinkZeile = Awaited<ReturnType<typeof listeEinladungslinks>>["eintraege"][number];

export async function holeEinladungslink(akteur: Akteur, id: string): Promise<LinkZeile> {
  verlangeLesen(akteur);
  const l = await db.interessentLink.findUnique({ where: { id }, select: ZEILE });
  if (!l) throw new NichtGefundenFehler(UNBEKANNT_LINK);
  await verlangeOrt(akteur, { wohnungId: l.wohnungId }, "lesen", UNBEKANNT_LINK);
  return (await ergaenze(akteur, [l], new Date()))[0];
}
