import { redirect } from "next/navigation";
import { cache } from "react";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { leseAnsichtCookie, leseSitzungsToken } from "@/server/anmeldung/cookie";
import { sitzungsStandFuerToken, type SitzungsStand } from "@/server/anmeldung/sitzungs-stand";
import { auth } from "@/server/auth";
import { ansichtAkteur } from "@/server/mieteransicht";
import { NichtAngemeldetFehler, VerbotenFehler } from "./fehler";
import { istMieter, type Akteur } from "./regeln";

/**
 * Stand der Web-Sitzung dieser Anfrage. Auth.js prüft und verlängert die Sitzung (Verwalter); maßgeblich ist
 * danach `sitzungsStandFuerToken`: Rolle, Freischaltung, Mieter-Zugang und zweiter Faktor. Im Eingang der Mieter geht eine laufende
 * Ansicht der Verwaltung vor (eigenes Cookie, src/server/mieteransicht.ts).
 */
export const ladeSitzungsStand = cache(async (): Promise<SitzungsStand> => {
  if (istEingangFuerMieter()) {
    const akteur = await ansichtAkteur(await leseAnsichtCookie());
    if (akteur) return { stand: "ok", akteur };
  }
  const sitzung = await auth();
  if (!sitzung?.user?.id) return { stand: "keine" };
  const stand = await sitzungsStandFuerToken(await leseSitzungsToken());
  if (stand.stand === "ok" && stand.akteur.nutzer.id !== sitzung.user.id) return { stand: "keine" };
  if (stand.stand === "zweiter-faktor" && stand.userId !== sitzung.user.id) return { stand: "keine" };
  return stand;
});

/**
 * Lädt den Akteur der aktuellen Anfrage aus der Web-Sitzung, oder null (auch, solange der zweite Faktor fehlt).
 * Seiten und Server Actions nehmen nur die Sitzung; REST und MCP nehmen `verlangeKeyAkteur` (key-akteur.ts).
 */
export const ladeAkteur = cache(async (): Promise<Akteur | null> => {
  const stand = await ladeSitzungsStand();
  return stand.stand === "ok" ? stand.akteur : null;
});

/**
 * Für Route-Handler und Server Actions des Verwaltungsbereichs: wirft NichtAngemeldetFehler (401),
 * für Mieter VerbotenFehler (403). Die Dienste prüfen die Rolle zusätzlich selbst.
 */
export async function verlangeAkteur(): Promise<Akteur> {
  const akteur = await ladeAkteur();
  if (!akteur) throw new NichtAngemeldetFehler();
  if (istMieter(akteur)) throw new VerbotenFehler();
  return akteur;
}

/** Für Server Actions und Routen, die alle angemeldeten Personen nutzen (Konto, Mieter-Bereich). */
export async function verlangeSitzungsAkteur(): Promise<Akteur> {
  const akteur = await ladeAkteur();
  if (!akteur) throw new NichtAngemeldetFehler();
  return akteur;
}

async function akteurOderUmleitung(): Promise<Akteur> {
  const stand = await ladeSitzungsStand();
  if (stand.stand === "zweiter-faktor") redirect("/anmelden/zweiter-faktor");
  if (stand.stand !== "ok") redirect("/anmelden");
  return stand.akteur;
}

/** Für Seiten des Verwaltungsbereichs: Unangemeldete → /anmelden, Mieter → /mein. */
export async function akteurFuerSeite(): Promise<Akteur> {
  const akteur = await akteurOderUmleitung();
  if (istMieter(akteur)) redirect("/mein");
  return akteur;
}

/** Für Seiten des Mieter-Bereichs /mein: Unangemeldete → /anmelden, alle anderen Rollen → /. */
export async function mieterFuerSeite(): Promise<Extract<Akteur, { art: "sitzung" }>> {
  const akteur = await akteurOderUmleitung();
  if (!istMieter(akteur) || akteur.art !== "sitzung") redirect("/");
  return akteur;
}
