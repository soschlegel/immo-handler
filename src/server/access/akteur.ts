import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/server/auth";
import { NichtAngemeldetFehler } from "./fehler";
import type { Akteur } from "./regeln";

/**
 * Lädt den Akteur der aktuellen Anfrage aus der Web-Sitzung, oder null.
 * API-Keys (Akteur mit art "key") kommen in Paket 3 dazu.
 */
export const ladeAkteur = cache(async (): Promise<Akteur | null> => {
  const sitzung = await auth();
  const nutzer = sitzung?.user;
  if (!nutzer?.id || !nutzer.email) return null;
  return {
    art: "sitzung",
    nutzer: { id: nutzer.id, email: nutzer.email, name: nutzer.name ?? null, rolle: nutzer.rolle },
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
