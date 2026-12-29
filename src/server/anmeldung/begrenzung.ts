// Versuchsgrenzen der Anmeldewege. Die Zähler liegen in der Datenbank (Tabelle Anmeldeversuch, Paket „luecken2“): Verwaltung und Mieter-Image
// zählen gemeinsam, ein Neustart setzt nichts zurück. Sie ergänzen die Sperre je Konto (sperre.ts).
//
// - Gezählt wird nur über die Datenbank-Funktion `zaehle_anmeldeversuch` (Migration luecken2): ein Befehl, also ohne Lücke zwischen Lesen und
//   Schreiben. Zeit und Fenster (15 Minuten) bestimmt die Datenbank, nicht der Aufrufer.
// - Schlüssel ist SHA-256 aus Bereich und Wert, ohne Geheimnis: Verwaltung und Mieter-Image haben verschiedene und sollen denselben Zähler
//   treffen. Eine IP-Adresse ließe sich daraus durch Ausprobieren zurückrechnen; deshalb löscht der Worker jede Zeile nach Ablauf des Fensters
//   (src/server/wartung/anmeldeversuche.ts).
// - Das Mieter-Image darf nur Bereiche mit der Vorsilbe „mieter-“ zählen, und nur aufwärts. Zähler für Konten der Verwaltung heißen deshalb
//   nie so; sonst könnte ein übernommenes Mieter-Image die Verwaltung aussperren.
// - Scheitert die Abfrage, scheitert auch der Versuch: `pruefe` wirft, nie gilt er als erlaubt.
//
// Immer mit `await` und außerhalb einer Transaktion aufrufen, damit der Versuch auch dann zählt, wenn sie zurückgerollt wird.

import { createHash } from "node:crypto";
import type { Rolle } from "@/server/access/regeln";
import type { BegrenzungsErgebnis } from "@/server/begrenzung";
import { db } from "@/server/db";

export type { BegrenzungsErgebnis };

export class Versuchsgrenze {
  constructor(
    private readonly bereich: `${"mieter" | "verwaltung"}-${string}`,
    private readonly grenze: number,
  ) {}

  /** Zählt einen Versuch; über der Grenze abgelehnt, bis das Fenster (15 Minuten ab dem ersten Versuch) vorbei ist. */
  async pruefe(wert: string): Promise<BegrenzungsErgebnis> {
    const schluessel = createHash("sha256").update(`${this.bereich}:${wert}`).digest("hex");
    const [z] = await db.$queryRaw<{ versuche: number; warten: number }[]>`SELECT versuche, warten FROM zaehle_anmeldeversuch(${this.bereich}, ${schluessel})`;
    if (!z) throw new Error("Anmeldeversuch nicht gezählt.");
    return z.versuche > this.grenze ? { erlaubt: false, wartenSekunden: z.warten } : { erlaubt: true };
  }
}

export const MAX_VERSUCHE_ZWEITER_FAKTOR = 5;

export const neueBegrenzungen = () => ({
  /** Passwort-Anmeldung je E-Mail-Adresse (auch für unbekannte Adressen). */
  anmeldungJeAdresse: new Versuchsgrenze("mieter-anmeldung-adresse", 10),
  /** Passwort-Anmeldung je Absender (IP-Adresse). */
  anmeldungJeAbsender: new Versuchsgrenze("mieter-anmeldung-absender", 30),
  /** Abrufe und Absenden der Einladungsseite je Absender. */
  einladungJeAbsender: new Versuchsgrenze("mieter-einladung-absender", 30),
  /** Öffentliche Formulare für Interessenten (Abrufen, Speichern, Hochladen) je Absender (Paket „interessenten“). */
  interessentenJeAbsender: new Versuchsgrenze("mieter-interessenten-absender", 60),
  /** Passwort ändern (Prüfung des bisherigen Passworts) je Nutzer (Paket „sicher“); ein Passwort haben nur Mieter. */
  passwortAendernJeNutzer: new Versuchsgrenze("mieter-passwort-nutzer", 5),
  zweiterFaktorMieter: faktorGrenzen("mieter"),
  zweiterFaktorVerwaltung: faktorGrenzen("verwaltung"),
});

function faktorGrenzen(wer: "mieter" | "verwaltung") {
  return {
    /** Versuche für den zweiten Faktor je Sitzung; danach wird die Sitzung verworfen. */
    jeSitzung: new Versuchsgrenze(`${wer}-faktor-sitzung`, MAX_VERSUCHE_ZWEITER_FAKTOR),
    /**
     * Versuche für den zweiten Faktor je Nutzer (über alle Sitzungen); dieselbe Grenze gilt beim Einrichten und
     * Abschalten auf der Konto-Seite (Paket „sicher“), damit sich Codes dort nicht durchprobieren lassen.
     */
    jeNutzer: new Versuchsgrenze(`${wer}-faktor-nutzer`, 10),
  };
}

export const anmeldeBegrenzung = neueBegrenzungen();

/** Versuchsgrenzen des zweiten Faktors; Konten der Verwaltung zählen getrennt (Dateikopf). */
export const zweiterFaktorGrenzen = (rolle: Rolle) => (rolle === "MIETER" ? anmeldeBegrenzung.zweiterFaktorMieter : anmeldeBegrenzung.zweiterFaktorVerwaltung);
