// Selbstnutzung einer Einheit (Paket „Häuser“): Zeiträume, in denen der Eigentümer die Einheit selbst nutzt.
// Getrennt von Mietverhältnissen; Überschneidungen in beiden Richtungen verhindert `pruefeBelegung`.

import { formatiereDatum } from "@/lib/datum";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefeBelegung } from "./belegung";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { selbstnutzungSchema } from "./schemata";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diesen Zeitraum der Selbstnutzung gibt es nicht.";

const MIT_EINHEIT = {
  wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;

/** Selbstnutzungen (optional einer Einheit), neueste zuerst. */
export async function listeSelbstnutzungen(akteur: Akteur, filter: { wohnungId?: string } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = undBereich(filter.wohnungId ? { wohnungId: filter.wohnungId } : {}, anWohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.selbstnutzung.count({ where }));
  return db.selbstnutzung.findMany({
    where,
    orderBy: [{ beginn: "desc" }, { erstelltAm: "desc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
    include: MIT_EINHEIT,
  });
}

export async function holeSelbstnutzung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const s = await db.selbstnutzung.findUnique({ where: { id }, include: MIT_EINHEIT });
  if (!s) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, s, "lesen", UNBEKANNT);
  return s;
}

export async function legeSelbstnutzungAn(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(selbstnutzungSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  return db.$transaction(async (tx) => {
    await pruefeBelegung(tx, wohnungId, daten);
    const s = await tx.selbstnutzung.create({ data: { ...daten, wohnungId } });
    await auditEintrag(tx, akteur, "anlegen", "Selbstnutzung", s.id, {
      wohnungId,
      beginn: formatiereDatum(s.beginn),
      ende: s.ende ? formatiereDatum(s.ende) : null,
    });
    return s;
  });
}

/** Ändert Zeitraum und Notiz; die Einheit ist fest. */
export async function aendereSelbstnutzung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(selbstnutzungSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.selbstnutzung.findUnique({ where: { id }, select: { wohnungId: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    await pruefeBelegung(tx, alt.wohnungId, daten, { selbstnutzungId: id });
    const { count } = await tx.selbstnutzung.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.selbstnutzung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Selbstnutzung", id, {
      beginn: formatiereDatum(daten.beginn),
      ende: daten.ende ? formatiereDatum(daten.ende) : null,
    });
    return tx.selbstnutzung.findUniqueOrThrow({ where: { id } });
  });
}

/** Löschen wie eine Unterangabe: ab EDITOR, nur über die Web-Sitzung. */
export async function loescheSelbstnutzung(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const s = await tx.selbstnutzung.findUnique({ where: { id } });
    if (!s) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, s, "aendern", UNBEKANNT);
    await tx.selbstnutzung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Selbstnutzung", id, { wohnungId: s.wohnungId, beginn: formatiereDatum(s.beginn) });
    return { wohnungId: s.wohnungId };
  });
}
