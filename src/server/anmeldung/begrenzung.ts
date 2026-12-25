// Begrenzungen der Anmeldewege im Speicher (je Prozess). Ergänzen die Sperre je Konto in der Datenbank.

import { Begrenzung } from "@/server/schnittstellen/begrenzung";

const FENSTER_MS = 15 * 60 * 1000;

interface Begrenzungen {
  /** Passwort-Anmeldung je E-Mail-Adresse (auch für unbekannte Adressen). */
  anmeldungJeAdresse: Begrenzung;
  /** Passwort-Anmeldung je Absender (IP-Adresse). */
  anmeldungJeAbsender: Begrenzung;
  /** Abrufe und Absenden der Einladungsseite je Absender. */
  einladungJeAbsender: Begrenzung;
  /** Versuche für den zweiten Faktor je Sitzung; danach wird die Sitzung verworfen. */
  zweiterFaktorJeSitzung: Begrenzung;
  /**
   * Versuche für den zweiten Faktor je Nutzer (über alle Sitzungen); dieselbe Grenze gilt beim Einrichten und
   * Abschalten auf der Konto-Seite (Paket „sicher“), damit sich Codes dort nicht durchprobieren lassen.
   */
  zweiterFaktorJeNutzer: Begrenzung;
  /** Öffentliche Formulare für Interessenten (Abrufen, Speichern, Hochladen) je Absender (Paket „interessenten“). */
  interessentenJeAbsender: Begrenzung;
  /** Passwort ändern (Prüfung des bisherigen Passworts) je Nutzer (Paket „sicher“). */
  passwortAendernJeNutzer: Begrenzung;
}

export const MAX_VERSUCHE_ZWEITER_FAKTOR = 5;

const globalFuerBegrenzung = globalThis as unknown as { immoAnmeldeBegrenzung?: Begrenzungen };

/** Gemeinsame Begrenzungen des Prozesses (überleben Hot Reload in der Entwicklung). */
export const anmeldeBegrenzung: Begrenzungen = (globalFuerBegrenzung.immoAnmeldeBegrenzung ??= {
  anmeldungJeAdresse: new Begrenzung(10, FENSTER_MS),
  anmeldungJeAbsender: new Begrenzung(30, FENSTER_MS),
  einladungJeAbsender: new Begrenzung(30, FENSTER_MS),
  zweiterFaktorJeSitzung: new Begrenzung(MAX_VERSUCHE_ZWEITER_FAKTOR, FENSTER_MS),
  zweiterFaktorJeNutzer: new Begrenzung(10, FENSTER_MS),
  passwortAendernJeNutzer: new Begrenzung(5, FENSTER_MS),
  interessentenJeAbsender: new Begrenzung(60, FENSTER_MS),
});
// Ein Prozess, der den Speicher aus einer älteren Fassung (Hot Reload) übernimmt, bekommt die neue Begrenzung dazu.
anmeldeBegrenzung.passwortAendernJeNutzer ??= new Begrenzung(5, FENSTER_MS);
anmeldeBegrenzung.interessentenJeAbsender ??= new Begrenzung(60, FENSTER_MS);
