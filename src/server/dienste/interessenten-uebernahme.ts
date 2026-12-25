// „Als Mieter übernehmen“ (Paket „interessenten“): Aus einem ausgewählten Interessenten entsteht nach einer Prüfmaske ein
// Mietverhältnis mit Mietern, Bankverbindung, Notfallkontakt und der Aufgabe zur Wohnungsgeberbestätigung – alles in einer Transaktion
// über die vorhandenen Dienste. Nur ab EDITOR in der Web-Oberfläche.
//
// Nicht übernommen werden Nachweise und die Antworten zur Prüfung (Beruf, Arbeitgeber, Einkommen, Haustiere, Insolvenz, Räumungstitel,
// Mietschulden, Kündigung): Sie bleiben am Interessenten und werden zur Löschung vorgemerkt (Vorgabe vier Wochen). Geburtsdatum und
// bisherige Anschrift stehen dort, bis sie gelöscht werden (für den Mietvertrag).

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import { PRUEFDATEN_WOCHEN_VORGABE } from "@/lib/interessenten/arten";
import { personName, pruefdatenFrist } from "@/lib/interessenten/regeln";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeStammdaten } from "@/server/interessenten/laden";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { UNBEKANNT_INTERESSENT, verlangeInteressent, wechsleStandInTx } from "./interessenten";
import { uebernahmeZusatzSchema } from "./interessenten-schemata";
import { setzeMieterBankInTx } from "./mieter-bank";
import { legeMietverhaeltnisAnInTx } from "./mietverhaeltnisse";
import { mietverhaeltnisSchema } from "./schemata";
import { legeWgbAufgabeAnInTx } from "./wgb-aufgabe";

export const MELDUNG_NICHT_AUSGEWAEHLT = "Als Mieter übernehmen geht erst, wenn der Stand „ausgewählt“ ist.";

/** Vorbelegung der Prüfmaske. */
export async function uebernahmeVorgaben(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const x = await db.interessent.findUnique({
    where: { id },
    select: { id: true, version: true, stand: true, wohnungId: true, wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } }, expose: { select: { kaltmieteCent: true, nebenkostenCent: true, kautionCent: true, freiAb: true } } } } },
  });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  const { personen, ...s } = await ladeStammdaten(db, id);
  return {
    ...x,
    mieter: personen.map((p) => ({ name: personName(p), email: p.email, telefon: p.telefon, anrede: p.anrede, nachname: p.name })),
    personen: s.erwachsene === null ? null : s.erwachsene + (s.kinder ?? 0),
    ...s,
  };
}

export async function uebernimmAlsMieter(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<{ mietverhaeltnisId: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  const z = pruefe(uebernahmeZusatzSchema, eingabe);
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;
      const x = await verlangeInteressent(tx, akteur, id);
      if (x.stand !== "AUSGEWAEHLT") throw new RegelFehler(MELDUNG_NICHT_AUSGEWAEHLT);
      if (x.version !== version) throw new KonfliktFehler();
      const mv = await legeMietverhaeltnisAnInTx(tx, akteur, x.wohnungId, daten);
      if (z.iban) await setzeMieterBankInTx(tx, akteur, mv.id, { iban: z.iban, kontoinhaber: z.kontoinhaber });
      if (z.notfallName) {
        const kontakt: Prisma.KontaktUncheckedCreateInput = {
          rolle: "ANGEHOERIGE",
          bezeichnung: ["Notfallkontakt", z.notfallBeziehung].filter(Boolean).join(", "),
          name: z.notfallName,
          telefon: z.notfallTelefon,
          mietverhaeltnisId: mv.id,
        };
        const k = await tx.kontakt.create({ data: kontakt, select: { id: true } });
        await auditEintrag(tx, akteur, "anlegen", "Kontakt", k.id, { mietverhaeltnisId: mv.id, rolle: "ANGEHOERIGE" });
      }
      if (z.wgbAufgabe) await legeWgbAufgabeAnInTx(tx, akteur, mv);
      await wechsleStandInTx(tx, akteur, x, "VERTRAG", { daten: { mietverhaeltnisId: mv.id, pruefdatenLoeschenAb: pruefdatenFrist(heute(), z.pruefdatenWochen ?? PRUEFDATEN_WOCHEN_VORGABE) } });
      return { mietverhaeltnisId: mv.id };
    },
    { timeout: 20_000 },
  );
}
