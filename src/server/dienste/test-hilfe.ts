// Hilfen für Datenbank-Tests der Dienste. Nur in *.test.ts verwenden.

import { afterAll, beforeEach } from "vitest";
import type { Akteur, Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";
import { istArbeiterDatenbank } from "@/server/testdatenbank/name";

/** true, wenn eine Test-Datenbank konfiguriert ist; dann zeigt DATABASE_URL_TEST auf die Kopie dieses Arbeiters (…_test_w<n>_test). */
export const hatTestDatenbank = istArbeiterDatenbank(process.env.DATABASE_URL_TEST);

const TABELLEN = [
  "AuditLog",
  "Mietvertragsentwurf",
  "Vermieterangaben",
  "Eigentumsanteil",
  "Eigentuemer",
  "Aufgabe",
  "Vertrag",
  "Buchung",
  "Darlehen",
  "Grundsteuer",
  "Kontakt",
  "Mieter",
  "Abrechnungsposten",
  "Dokument",
  "Email",
  "EmailRegel",
  "Abrechnung",
  "Mietverhaeltnis",
  "Wohnung",
  "Wohnobjekt",
  "Hausverwaltung",
  "Job",
  "KiEndpunkt",
  "GmailVerbindung",
  "EingangsDatei",
  "UploadAdresse",
  "Zaehlerstand",
  "ProtokollFoto",
  "Uebergabeprotokoll",
  "Zaehler",
  "Kontoimport",
  "Kontoumsatz",
  "KontoZuordnung",
  "KontoRegel",
  "KontoProfil",
  "KilometersatzAnpassung",
  "Anmeldeversuch",
];

/** Leert die Fachtabellen vor jedem Test und trennt am Ende die Verbindung. */
export function mitLeererDatenbank(): void {
  beforeEach(async () => {
    if (!hatTestDatenbank || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
      throw new Error("Datenbank-Tests nur gegen eine Kopie der Test-Datenbank (Name auf _test_w<n>_test).");
    }
    await db.$executeRawUnsafe(`TRUNCATE ${TABELLEN.map((t) => `"${t}"`).join(", ")} CASCADE`);
  });
  afterAll(async () => {
    await db.$disconnect();
  });
}

export function akteur(rolle: Rolle, art: "sitzung" | "key" = "sitzung"): Akteur {
  const nutzer = { id: `nutzer-${rolle.toLowerCase()}`, email: `${rolle.toLowerCase()}@example.com`, name: rolle, rolle, eingeschraenkt: false };
  return art === "sitzung" ? { art, nutzer } : { art, nutzer, scope: "WRITE", keyPraefix: "immo_test" };
}

export const admin = akteur("ADMIN");
export const editor = akteur("EDITOR");
export const viewer = akteur("VIEWER");
/** Admin-Nutzer über einen Schreib-Key: darf ändern, aber nie löschen. */
export const adminKey = akteur("ADMIN", "key");

export const mieterEingabe = [{ name: "Erika Muster", email: "erika@example.com", telefon: "0170 123" }];
