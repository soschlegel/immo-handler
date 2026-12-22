// Wer Erinnerungen bekommt (Paket „erinnerungen“, Entscheidung „jede Person für ihre Objekte“): alle Personen mit
// Zugang zur Verwaltung, also freigeschaltete Konten außer Mietern. Der Akteur entsteht je Lauf neu wie bei einer
// Anfrage (Rolle = Minimum aus gespeicherter Rolle und Freischaltung, Einschränkung aus der Einladung), damit eine
// Herabstufung oder Sperre sofort wirkt. Er liest nur (Anlässe und Anzeige), nie schreibend in Fachdaten.

import { leseEinstellungen, type ErinnerungsEinstellungen } from "@/lib/erinnerungen/einstellungen";
import { minimaleRolle, type Akteur } from "@/server/access/regeln";
import { freischaltungFuer } from "@/server/anmeldung/abgleich";
import { db } from "@/server/db";

export interface Person {
  akteur: Akteur;
  einstellungen: ErinnerungsEinstellungen;
}

export async function personenFuerLauf(nurNutzerId?: string): Promise<Person[]> {
  const nutzer = await db.user.findMany({
    where: { rolle: { not: "MIETER" }, ...(nurNutzerId ? { id: nurNutzerId } : {}) },
    select: { id: true, email: true, name: true, rolle: true, erinnerungsEinstellungen: true },
    orderBy: { id: "asc" },
  });
  const personen: Person[] = [];
  for (const u of nutzer) {
    const f = await freischaltungFuer(u.email, true);
    if (!f.erlaubt) continue;
    const rolle = minimaleRolle(u.rolle, f.rolle);
    personen.push({
      akteur: { art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle, eingeschraenkt: f.eingeschraenkt && rolle !== "ADMIN" } },
      einstellungen: leseEinstellungen(u.erinnerungsEinstellungen),
    });
  }
  return personen;
}
