// Reine Rechte-Regeln (Entwurf Abschnitt 4). Keine Abhängigkeiten zu Datenbank oder Next.

export const ROLLEN = ["VIEWER", "EDITOR", "ADMIN"] as const;
export type Rolle = (typeof ROLLEN)[number];

export type KeyScope = "READ" | "WRITE";

export interface AkteurNutzer {
  id: string;
  email: string;
  name: string | null;
  rolle: Rolle;
}

/** Wer handelt: angemeldete Person in der Web-Sitzung oder ein API-Key (ab Paket 3). */
export type Akteur =
  | { art: "sitzung"; nutzer: AkteurNutzer }
  | { art: "key"; nutzer: AkteurNutzer; scope: KeyScope; keyPraefix: string };

export const ROLLEN_BEZEICHNUNG: Record<Rolle, string> = {
  VIEWER: "Betrachter",
  EDITOR: "Bearbeiter",
  ADMIN: "Administrator",
};

const RANG: Record<Rolle, number> = { VIEWER: 1, EDITOR: 2, ADMIN: 3 };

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
