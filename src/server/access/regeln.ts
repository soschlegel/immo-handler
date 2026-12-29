// Reine Rechte-Regeln (Entwurf Abschnitt 4). Keine Abhängigkeiten zu Datenbank oder Next.

import type { Ansicht } from "@/lib/ansicht/bereiche";

/** Alle Rollen, aufsteigend. MIETER liegt unter VIEWER und darf nur den eigenen Bereich /mein sehen. */
export const ROLLEN = ["MIETER", "VIEWER", "EDITOR", "ADMIN"] as const;
export type Rolle = (typeof ROLLEN)[number];

/** Rollen der Verwaltung (Einladung, Rollenwahl). MIETER entsteht nur über einen Mieter-Zugang. */
export const VERWALTER_ROLLEN = ["VIEWER", "EDITOR", "ADMIN"] as const;
export type VerwalterRolle = (typeof VERWALTER_ROLLEN)[number];

export type KeyScope = "READ" | "WRITE";

export interface AkteurNutzer {
  id: string;
  email: string;
  name: string | null;
  rolle: Rolle;
  /**
   * Eingeschränkte Sicht (Paket „zugang“): nur Orte der verknüpften Eigentümer und Freigaben (`sicht.ts`).
   * Je Anfrage frisch aus der Freischaltung (Einladung) bestimmt, nie aus dem Sitzungs-Cookie; nie bei ADMIN.
   */
  eingeschraenkt: boolean;
  /**
   * Paket „nachzug“: seit wann die Hinweise („Was steht an“) neu zu bestimmen sind (`User.hinweiseVorgemerktAm`),
   * aus derselben Abfrage wie die Web-Sitzung (keine Mehrkosten je Seitenaufruf). null = nichts vorgemerkt;
   * fehlt das Feld (Keys, Worker, Tests), liest der Dienst es nach.
   */
  hinweiseVorgemerktAm?: Date | null;
  /** Paket „ansicht“: persönliche Einstellungen der Oberfläche, nur bei der Web-Sitzung. Nie für Rechte oder Filter verwenden. */
  ansicht?: Ansicht;
  zuschnittVorschlagen?: boolean;
}

/** Die Verwaltung sieht sich den Bereich eines Mieters an (Paket „mieteradresse“): nur dieses Mietverhältnis, nur lesen, nur im Eingang der Mieter. */
export interface NurAnsicht {
  mietverhaeltnisId: string;
  bis: Date;
}

/** Wer handelt: angemeldete Person in der Web-Sitzung oder ein API-Key (ab Paket 3). */
export type Akteur =
  | { art: "sitzung"; nutzer: AkteurNutzer; nurAnsicht?: NurAnsicht }
  | { art: "key"; nutzer: AkteurNutzer; scope: KeyScope; keyPraefix: string };

export const ROLLEN_BEZEICHNUNG: Record<Rolle, string> = {
  MIETER: "Mieter",
  VIEWER: "Betrachter",
  EDITOR: "Bearbeiter",
  ADMIN: "Administrator",
};

const RANG: Record<Rolle, number> = { MIETER: 0, VIEWER: 1, EDITOR: 2, ADMIN: 3 };

export function rollenRang(rolle: Rolle): number {
  return RANG[rolle];
}

export function istRolle(wert: unknown): wert is Rolle {
  return typeof wert === "string" && (ROLLEN as readonly string[]).includes(wert);
}

/** true, wenn `rolle` mindestens `mindestens` ist. */
export function hatMindestens(rolle: Rolle, mindestens: Rolle): boolean {
  return RANG[rolle] >= RANG[mindestens];
}

/** Die niedrigere zweier Rollen. */
export function minimaleRolle(a: Rolle, b: Rolle): Rolle {
  return RANG[a] <= RANG[b] ? a : b;
}

/** Höchste Rolle, die ein Key-Scope erlaubt: READ → VIEWER, WRITE → EDITOR. */
export function rolleAusScope(scope: KeyScope): Rolle {
  return scope === "WRITE" ? "EDITOR" : "VIEWER";
}

/** Wirksame Rolle: bei Sitzung die Nutzerrolle, bei Key das Minimum aus Nutzerrolle und Scope. */
export function wirksameRolle(akteur: Akteur): Rolle {
  if (akteur.art === "sitzung") return akteur.nutzer.rolle;
  return minimaleRolle(akteur.nutzer.rolle, rolleAusScope(akteur.scope));
}

/** true für Mieter-Konten (eigener Bereich /mein, keine Verwaltungsrechte). */
export function istMieter(akteur: Akteur): boolean {
  return akteur.nutzer.rolle === "MIETER";
}

/** Nur Ansicht der Verwaltung im Eingang der Mieter: kein Konto, kein Schreiben. */
export function istNurAnsicht(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && akteur.nurAnsicht !== undefined;
}

/** Lesen ab VIEWER. */
export function darfLesen(akteur: Akteur): boolean {
  return hatMindestens(wirksameRolle(akteur), "VIEWER");
}

/** Anlegen und Ändern ab EDITOR. */
export function darfSchreiben(akteur: Akteur): boolean {
  return hatMindestens(wirksameRolle(akteur), "EDITOR");
}

/** Löschen und Verwaltung (Nutzer, Keys, Gmail): nur ADMIN über die Web-Sitzung, nie über Keys. */
export function darfVerwalten(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && akteur.nutzer.rolle === "ADMIN";
}

/**
 * Löschen einer Unterangabe (z. B. eines Kontakts): ab EDITOR, aber nur über die Web-Sitzung, nie über Keys.
 */
export function darfUnterangabeLoeschen(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && hatMindestens(akteur.nutzer.rolle, "EDITOR");
}
