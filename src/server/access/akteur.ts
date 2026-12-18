import { redirect } from "next/navigation";
import { cache } from "react";
import { freischaltungFuer } from "@/server/anmeldung/abgleich";
import { auth } from "@/server/auth";
import { NichtAngemeldetFehler } from "./fehler";
import { minimaleRolle, type Akteur } from "./regeln";

/** Key-Akteur für REST- und MCP-Routen (nur Bearer-Key, nie die Sitzung). */
export { verlangeKeyAkteur } from "./key-akteur";

/**
 * Lädt den Akteur der aktuellen Anfrage aus der Web-Sitzung, oder null.
 * Seiten und Server Actions nehmen nur die Sitzung; API-Routen nehmen `verlangeKeyAkteur`.
 */
export const ladeAkteur = cache(async (): Promise<Akteur | null> => {
  const sitzung = await auth();
  const nutzer = sitzung?.user;
  if (!nutzer?.id || !nutzer.email) return null;
  // Rolle je Anfrage frisch: Auth.js liest den Nutzer bei jeder Anfrage aus der Datenbank. Zusätzlich gilt
  // die aktuelle Freischaltung (ADMIN_EMAILS, Einladung), damit eine Änderung der Umgebung ebenfalls sofort wirkt.
  const freischaltung = await freischaltungFuer(nutzer.email, true);
  if (!freischaltung.erlaubt) return null;
  return {
    art: "sitzung",
    nutzer: {
      id: nutzer.id,
      email: nutzer.email,
      name: nutzer.name ?? null,
      rolle: minimaleRolle(nutzer.rolle, freischaltung.rolle),
    },
  };
});

/** Für Route-Handler und Server Actions: wirft NichtAngemeldetFehler (401). */
export async function verlangeAkteur(): Promise<Akteur> {
  const akteur = await ladeAkteur();
  if (!akteur) throw new NichtAngemeldetFehler();
  return akteur;
}

/** Für Seiten: leitet Unangemeldete auf /anmelden um. */
export async function akteurFuerSeite(): Promise<Akteur> {
  const akteur = await ladeAkteur();
  if (!akteur) redirect("/anmelden");
  return akteur;
}
