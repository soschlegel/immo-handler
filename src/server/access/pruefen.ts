import { VerbotenFehler } from "./fehler";
import { darfLesen, darfSchreiben, darfUnterangabeLoeschen, darfVerwalten, type Akteur } from "./regeln";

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
