// Kilometersatz je Jahr (Paket „steuer2“): Der Betreiber (ADMIN über die Web-Sitzung) hinterlegt je Jahr einen eigenen Satz
// oder setzt ihn auf den mitgelieferten zurück (Muster `richtwerte.ts`). Lesen ab VIEWER, weil „Anfahrt erfassen“ damit
// rechnet. Regeln und Rechtsstand: `src/lib/fahrten/kilometersatz.ts`. AuditLog „kilometersatz-setzen“. Schon erfasste
// Anfahrten sind normale Buchungen; ihr Betrag ändert sich nicht mit dem Satz.

import { z } from "zod";
import { KM_SATZ_AB_JAHR, KM_SATZ_BIS_JAHR, KM_SATZ_STAND, kilometersatzFuer, mitgelieferterSatz } from "@/lib/fahrten/kilometersatz";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeUneingeschraenkt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { jahrPflicht } from "./finanz-schemata";
import { pruefe } from "./gemeinsam";
import { euroOpt } from "./schemata";

/** Eigene Sätze als Jahr → Cent je Kilometer (für Formular und Dienst). */
export async function eigeneKilometersaetze(akteur: Akteur): Promise<Record<number, number>> {
  verlangeLesen(akteur);
  const zeilen = await db.kilometersatzAnpassung.findMany({ select: { jahr: true, centJeKm: true } });
  return Object.fromEntries(zeilen.map((z) => [z.jahr, z.centJeKm]));
}

/** Jahre von `heuteJahr + 1` zurück (fünf Jahre), dazu alle mit eigenem Satz; neueste zuerst. */
export async function listeKilometersaetze(akteur: Akteur, heuteJahr: number) {
  const eigene = await eigeneKilometersaetze(akteur);
  const jahre = new Set(Object.keys(eigene).map(Number));
  for (let j = Math.max(KM_SATZ_AB_JAHR, heuteJahr - 5); j <= heuteJahr + 1; j++) jahre.add(j);
  return {
    stand: KM_SATZ_STAND,
    jahre: [...jahre]
      .sort((a, b) => b - a)
      .map((jahr) => ({ jahr, mitgeliefertCent: mitgelieferterSatz(jahr), eigenerCent: eigene[jahr] ?? null, wirksam: kilometersatzFuer(jahr, eigene) })),
    /** letztes Jahr mit eigenem oder mitgeliefertem Satz; danach wird er nur übernommen */
    bekanntBis: Math.max(KM_SATZ_BIS_JAHR, ...Object.keys(eigene).map(Number)),
  };
}

const setzenSchema = z.object({
  jahr: jahrPflicht().refine((j) => j >= 1990, "Bitte ein Jahr ab 1990 angeben."),
  /** Euro je gefahrenem Kilometer; leer = zurücksetzen */
  satz: euroOpt(),
});

export async function setzeKilometersatz(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  verlangeUneingeschraenkt(akteur);
  const d = pruefe(setzenSchema, eingabe);
  if (d.satz !== null && (d.satz < 1 || d.satz > 500)) throw new EingabeFehler({ satz: "Bitte einen Satz von 0,01 € bis 5,00 € je Kilometer angeben, z. B. 0,30." });
  return db.$transaction(async (tx) => {
    if (d.satz === null) {
      const alt = await tx.kilometersatzAnpassung.findUnique({ where: { jahr: d.jahr } });
      if (alt) {
        await tx.kilometersatzAnpassung.delete({ where: { jahr: d.jahr } });
        await auditEintrag(tx, akteur, "kilometersatz-setzen", "KilometersatzAnpassung", alt.id, { jahr: d.jahr, zurueckgesetzt: true });
      }
      return { jahr: d.jahr, angepasst: false };
    }
    const s = await tx.kilometersatzAnpassung.upsert({
      where: { jahr: d.jahr },
      create: { jahr: d.jahr, centJeKm: d.satz },
      update: { centJeKm: d.satz, version: { increment: 1 } },
    });
    await auditEintrag(tx, akteur, "kilometersatz-setzen", "KilometersatzAnpassung", s.id, { jahr: d.jahr, centJeKm: d.satz });
    return { jahr: d.jahr, angepasst: true };
  });
}
