import { VerbotenFehler } from "./fehler";
import { darfLesen, darfSchreiben, darfUnterangabeLoeschen, darfVerwalten, istNurAnsicht, type Akteur } from "./regeln";

// Prüfungen für den Anfang jeder Dienstfunktion: werfen VerbotenFehler (403).

export function verlangeLesen(akteur: Akteur): void {
  if (!darfLesen(akteur)) throw new VerbotenFehler();
}

export function verlangeSchreiben(akteur: Akteur): void {
  if (!darfSchreiben(akteur)) throw new VerbotenFehler("Ändern ist erst ab der Rolle Bearbeiter erlaubt.");
}

export function verlangeVerwalten(akteur: Akteur): void {
  if (!darfVerwalten(akteur)) {
    throw new VerbotenFehler("Nur Administratoren dürfen das, und nur über die Web-Oberfläche.");
  }
}

export function verlangeUnterangabeLoeschen(akteur: Akteur): void {
  if (!darfUnterangabeLoeschen(akteur)) {
    throw new VerbotenFehler("Löschen ist erst ab der Rolle Bearbeiter erlaubt, und nur über die Web-Oberfläche.");
  }
}

export const MELDUNG_NUR_ANSICHT = "Das ist die Ansicht der Verwaltung: Hier lässt sich nichts ändern.";

/** Am Anfang jedes Schreibwegs des Mieterbereichs und des eigenen Kontos: nicht in der Ansicht der Verwaltung. */
export function verlangeEigeneAnmeldung(akteur: Akteur): void {
  if (istNurAnsicht(akteur)) throw new VerbotenFehler(MELDUNG_NUR_ANSICHT);
}

/** Nur ein Mensch in der Web-Oberfläche, kein API-Key (Paket „interessenten“). */
export function verlangeWeb(akteur: Akteur): void {
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Das geht nur in der Web-Oberfläche, nicht mit einem API-Key.");
}
