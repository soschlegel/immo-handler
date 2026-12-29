// Zusätzliche Daten der Gruppe „mieter“ (Aufruf nur aus e2e/lauf.mjs, über tsx, nach den Grunddaten): offener Link und Link mit PIN für
// Interessenten, Einladung eines zweiten Mieters und eine Sitzung der Verwaltung. In der vollen App entstünden sie über die
// Verwaltung; das Mieter-Image hat keine. Alles läuft über die Dienste mit dem Test-Admin als Akteur.
// Schreibt die Adressen als JSON in die Datei aus dem ersten Argument.

import { writeFileSync } from "node:fs";
import type { Akteur } from "@/server/access/regeln";
import { erstelleTestSitzung, holeTestAdmin } from "@/server/anmeldung/test-anmeldung";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { legeInteressentAn, setzeInteressentStand } from "@/server/dienste/interessenten";
import { erzeugeInteressentLink, erzeugeOffenenLink } from "@/server/dienste/interessenten-links";
import { erzeugeMieterEinladung } from "@/server/dienste/mieter-zugang";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeVermieterangabenAn } from "@/server/dienste/vermieterangaben";
import { fuehreMieterImageAngabenNach } from "@/server/mieter-image-angaben-nachfuehren";
import { richteMieterRolleEin } from "@/server/mieter-rolle/einrichten";
import { lauf, mietverhaeltnisPfad, nachbarName } from "./grundlage";

export interface MieterDaten {
  offenerLink: string;
  pinLink: string;
  pin: string;
  einladung: string;
  zweiterMieter: string;
  verwaltungsSitzung: string;
  /** Dokument am Mietverhältnis der Grunddaten ohne Freigabe (Adresse in der Verwaltung) */
  internesDokument: string;
}

async function legeAn(): Promise<MieterDaten> {
  const u = await db.$transaction((tx) => holeTestAdmin(tx));
  const a: Akteur = { art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle: "ADMIN", eingeschraenkt: false } };
  await legeVermieterangabenAn(a, { name: `Vera Vermieter ${lauf}`, anschrift: "Eigenweg 1\n10115 Berlin", email: "vera@example.com" });
  const [frei, zweite] = await db.wohnung.findMany({ where: { wohnobjekt: { name: nachbarName } }, orderBy: { bezeichnung: "asc" }, take: 2, select: { id: true } });

  const { id } = await legeInteressentAn(a, frei.id, { personen: [{ vorname: "Nele", name: `Interesse ${lauf}`, telefon: "030 111" }] });
  const version = String((await db.interessent.findUniqueOrThrow({ where: { id } })).version);
  await setzeInteressentStand(a, id, version, { stand: "AUSGEWAEHLT" });
  const mitPin = await erzeugeInteressentLink(a, id, "ENTSCHEIDUNG", { kaltmiete: "650", mitPin: "ja" });
  const offen = await erzeugeOffenenLink(a, frei.id, { kaltmiete: "650", zimmer: "ja" });

  const intern = await legeDokumentAn(a, { titel: `Nachtrag ${lauf}`, kategorie: "SONSTIGES", mietverhaeltnisId: mietverhaeltnisPfad.split("/").at(-1)! }, { name: "nachtrag.txt", inhalt: Buffer.from(`Nachtrag ${lauf}\n`) });

  const zweiterMieter = `zweit-${lauf}@example.com`;
  const mv = await legeMietverhaeltnisAn(a, zweite.id, { beginn: "2025-03-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: [{ name: `Zoe Zweit ${lauf}`, email: zweiterMieter }] });
  const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mv.id }, select: { id: true } });
  const einladung = await erzeugeMieterEinladung(a, mieter.id);
  return { offenerLink: offen.pfad, pinLink: mitPin.pfad, pin: mitPin.pin!, einladung: einladung.pfad, zweiterMieter, verwaltungsSitzung: (await erstelleTestSitzung()).sessionToken, internesDokument: `/dokumente/${intern.id}` };
}

try {
  const daten = await legeAn();
  // Beides erledigt im Stack der Worker beim Start; die Dateien reicht der Dienst mieter-dateien (e2e/lauf.mjs).
  await fuehreMieterImageAngabenNach();
  await richteMieterRolleEin(process.env.DATABASE_URL!, process.env.MIETER_DB_NUTZER!, process.env.MIETER_DB_PASSWORT!);
  writeFileSync(process.argv[2], JSON.stringify(daten));
} catch (fehler) {
  console.error(fehler);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
