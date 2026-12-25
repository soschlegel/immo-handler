// Beispieldaten für eine Entwicklungs-Datenbank (Funktionsdoku, Vorführen). Alles läuft über die Dienste mit dem
// Test-Admin als Akteur, damit Prüfungen und AuditLog wie in der App greifen. Mehrfach aufrufbar: Gibt es das
// Kenn-Wohnobjekt schon, werden nur die Teile „Häuser“, „Exposé“, „Belege“, „Eigentümer“ und „Nebenkosten“ ergänzt, falls sie fehlen. Aufruf: `npm run beispieldaten` (scripts/beispieldaten.ts).

import { KENN_KANDIDAT_ETW, legeKaufkandidatenAn } from "./kaufrechner";
import type { Akteur } from "@/server/access/regeln";
import { holeTestAdmin } from "@/server/anmeldung/test-anmeldung";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { legeDokumentBeispieleAn } from "./dokumente";
import { legeErinnerungsBeispieleAn } from "./erinnerungen";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { legeBelegeAn } from "./belege";
import { legeKauf2BeispieleAn } from "./kauf2";
import { legeKauf3BeispieleAn } from "./kauf3";
import { KENN_OBJEKT, legeBestandAn } from "./bestand";
import { ergaenzeBeispielEigentum, legeBeispielEigentuemerAn } from "./eigentuemer";
import { legeBeispielZugangAn } from "./zugang";
import { legeExposeAn } from "./expose";
import { legeFinanzenAn } from "./finanzen";
import { legeAnlageVBeispieleAn } from "./steuer-anlage";
import { legeHinweisBeispieleAn } from "./hinweise";
import { legeSteuer2BeispieleAn } from "./steuer2";
import { legeHaeuserAn } from "./haeuser";
import { beispieldatenErlaubt } from "./schranke";
import { legeUebergabenAn, MIETERIN } from "./uebergaben";
import { legeVorgaengeAn } from "./vorgaenge";
import { legeMietkontoBeispieleAn } from "./mietkonto";
import { legeKautionsBeispieleAn } from "./kaution";
import { legeNebenkostenBeispieleAn } from "./nebenkosten";
import { legeKontoabgleichBeispieleAn } from "./kontoabgleich";
import { legeSchreibenBeispieleAn } from "./schreiben";
import { legeMieterhoehungBeispieleAn } from "./mieterhoehung";
import { legeKuendigungsBeispieleAn } from "./kuendigung";
import { legeKontaktBeispieleAn } from "./kontakte";
import { legeInteressentenBeispieleAn } from "./interessenten";
import { legeSchadenBeispieleAn } from "./schaeden";

/** Seiten mit Beispielinhalt (Ids der angelegten Datensätze) und die Anmeldung der Beispiel-Mieterin. */
export interface BeispielStand {
  neu: boolean;
  wohnobjekt: string;
  wohnung: string;
  mietverhaeltnis: string;
  abrechnung: string;
  uebergabeEntwurf: string;
  mietvertrag: string;
  /** Einheit mit Exposé-Angaben, Fotos und Grundriss (Paket „Exposé“). */
  exposeWohnung: string;
  /** Kaufkandidat mit zwei Szenarien (Paket „kaufrechner“). */
  kaufkandidat: string;
  /** Offener Exposé-Vorschlag am Kaufkandidaten (Paket „kauf2“). */
  exposeVorschlag: string | null;
  mieterin: { email: string; passwort: string };
}

async function testAdminAkteur(): Promise<Akteur> {
  const u = await db.$transaction((tx) => holeTestAdmin(tx));
  return { art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle: "ADMIN", eingeschraenkt: false } };
}

/** Arbeitet die Warteschlange ab (Text der Dokumente auslesen), höchstens `max` Jobs. */
async function arbeiteJobsAb(max = 50): Promise<void> {
  registriereAlleJobArten();
  for (let i = 0; i < max; i++) {
    const r = await bearbeiteNaechstenJob();
    if (r === "leer" || r === "zurueckgestellt") return;
  }
}

async function leseStand(neu: boolean): Promise<BeispielStand> {
  const objekt = await db.wohnobjekt.findFirstOrThrow({ where: { name: KENN_OBJEKT }, select: { id: true } });
  const wohnung = await db.wohnung.findFirstOrThrow({ where: { wohnobjektId: objekt.id, bezeichnung: "WE 1" }, select: { id: true } });
  const mv = await db.mietverhaeltnis.findFirstOrThrow({ where: { wohnungId: wohnung.id, ende: null }, select: { id: true } });
  const abrechnung = await db.abrechnung.findFirstOrThrow({ where: { wohnungId: wohnung.id, art: "HAUSGELD" }, select: { id: true }, orderBy: { jahr: "desc" } });
  const entwurf = await db.uebergabeprotokoll.findFirstOrThrow({ where: { status: "ENTWURF", mietverhaeltnis: { wohnung: { wohnobjektId: objekt.id } } }, select: { id: true } });
  const vertrag = await db.mietvertragsentwurf.findFirstOrThrow({ where: { mietverhaeltnis: { wohnung: { wohnobjektId: objekt.id } } }, select: { id: true } });
  const expose = await db.expose.findFirstOrThrow({ where: { wohnung: { bezeichnung: "Whg. 2" } }, select: { wohnungId: true } });
  const kandidat = await db.wohnobjekt.findFirstOrThrow({ where: { name: KENN_KANDIDAT_ETW }, select: { id: true } });
  const vorschlag = await db.auslesevorschlag.findFirst({ where: { wohnobjektId: kandidat.id, art: "EXPOSE" }, orderBy: { erstelltAm: "desc" }, select: { id: true } });
  return {
    neu,
    exposeWohnung: expose.wohnungId,
    kaufkandidat: kandidat.id,
    exposeVorschlag: vorschlag?.id ?? null,
    wohnobjekt: objekt.id,
    wohnung: wohnung.id,
    mietverhaeltnis: mv.id,
    abrechnung: abrechnung.id,
    uebergabeEntwurf: entwurf.id,
    mietvertrag: vertrag.id,
    mieterin: MIETERIN,
  };
}

export async function legeBeispieldatenAn(): Promise<BeispielStand> {
  if (!beispieldatenErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL)) {
    throw new Error("Beispieldaten nur in eine Entwicklungs-Datenbank (Name auf _dev) und nicht mit NODE_ENV=production.");
  }
  const a = await testAdminAkteur();
  if (await db.wohnobjekt.findFirst({ where: { name: KENN_OBJEKT }, select: { id: true } })) {
    // Ältere Beispieldaten: nur den Teil „Häuser“ ergänzen (legt nichts doppelt an).
    await legeHaeuserAn(a, new Date().getFullYear());
    await legeExposeAn(a);
    await legeBelegeAn(a, new Date().getFullYear());
    await legeBeispielEigentuemerAn(a);
    await legeBeispielZugangAn(a);
    await legeKaufkandidatenAn(a);
    await legeKauf2BeispieleAn(a);
    await legeKauf3BeispieleAn(a);
    await legeMietkontoBeispieleAn(a);
    await legeNebenkostenBeispieleAn(a, new Date().getFullYear() - 1);
    await legeAnlageVBeispieleAn(a, new Date().getFullYear());
    await legeSteuer2BeispieleAn(a, new Date().getFullYear());
    await legeHinweisBeispieleAn(a);
    await legeKautionsBeispieleAn(a);
    await legeErinnerungsBeispieleAn(a);
    await legeKontoabgleichBeispieleAn(a);
    await legeSchreibenBeispieleAn(a);
    await legeMieterhoehungBeispieleAn(a);
    await legeKuendigungsBeispieleAn(a);
    await legeSchadenBeispieleAn(a);
    await legeInteressentenBeispieleAn(a);
    await legeDokumentBeispieleAn(a);
    await legeKontaktBeispieleAn(a);
    await ergaenzeBeispielEigentum(a);
    return leseStand(false);
  }
  const bestand = await legeBestandAn(a);
  await legeBeispielEigentuemerAn(a);
  await legeBeispielZugangAn(a);
  await legeVorgaengeAn(a, bestand);
  await legeFinanzenAn(a, bestand, new Date().getFullYear());
  await legeUebergabenAn(a, bestand);
  await legeHaeuserAn(a, new Date().getFullYear());
  await legeExposeAn(a);
  await legeBelegeAn(a, new Date().getFullYear());
  await legeKaufkandidatenAn(a);
  await legeKauf2BeispieleAn(a);
  await legeKauf3BeispieleAn(a);
  await legeMietkontoBeispieleAn(a);
  await legeNebenkostenBeispieleAn(a, new Date().getFullYear() - 1);
  await legeAnlageVBeispieleAn(a, new Date().getFullYear());
  await legeSteuer2BeispieleAn(a, new Date().getFullYear());
  await legeHinweisBeispieleAn(a);
  await legeKautionsBeispieleAn(a);
  await arbeiteJobsAb();
  await legeErinnerungsBeispieleAn(a);
  await legeKontoabgleichBeispieleAn(a);
  await legeSchreibenBeispieleAn(a);
  await legeMieterhoehungBeispieleAn(a);
  await legeKuendigungsBeispieleAn(a);
  await legeSchadenBeispieleAn(a);
  await legeInteressentenBeispieleAn(a);
  await legeDokumentBeispieleAn(a);
  await legeKontaktBeispieleAn(a);
  await ergaenzeBeispielEigentum(a);
  return leseStand(true);
}
