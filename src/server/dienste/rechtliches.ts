// Schmale Lesefunktion für die öffentlichen Rechtsseiten (/datenschutz, /nutzungsbedingungen, /impressum).
//
// Bewusste Ausnahme von „jede Dienstfunktion bekommt einen Akteur“ (eingetragen in mieter-rechte.db.test.ts): Die
// Seiten sind ohne Anmeldung erreichbar, weil Google für den OAuth-Zustimmungsbildschirm und Besucher der
// Anmeldeseite sie lesen müssen. Deshalb liefert diese Funktion NUR, was dort ohnehin veröffentlicht wird:
//  - die Betreiberangaben = Vermieter-Angaben „für alle Wohnobjekte“, nur Name, Anschrift, vertreten durch, E-Mail
//    und Telefon (nie Bankverbindung, nie abweichende Angaben je Wohnobjekt, keine Ids);
//  - ob Gmail verbunden ist bzw. früher abgerufene E-Mails gespeichert sind (nur ja/nein, keine Adresse);
//  - welche Arten von Versandwegen eingerichtet sind (Gmail, SMTP), nie Server, Adresse oder Zugangsdaten;
//  - die Art des wirksamen KI-Endpunkts (fremd/lokal), nie Name, Modell, Adresse oder Key.
// Nur lesend; schreibt nichts, auch nicht ins AuditLog.

import type { Betreiber, GmailStand, KiArt, RechtlicherKontext } from "@/lib/rechtliches/kontext";
import { kiArtVon } from "@/lib/rechtliches/ki-art";
import { bestimmeWirksamenEndpunkt } from "@/lib/ki-wirksam";
import { db } from "@/server/db";

export interface OeffentlicheAngaben {
  betreiber: Betreiber | null;
  gmail: GmailStand | null;
  versand: RechtlicherKontext["versand"];
  ki: KiArt | null;
}

export async function oeffentlicheAngaben(): Promise<OeffentlicheAngaben> {
  const [betreiber, verbindung, email, wege, gesendet, kiAnzahl, kiAktiv] = await Promise.all([
    db.vermieterangaben.findFirst({
      where: { wohnobjektId: null },
      select: { name: true, anschrift: true, vertretenDurch: true, email: true, telefon: true },
    }),
    db.gmailVerbindung.findFirst({ select: { id: true } }),
    db.email.findFirst({ select: { id: true } }),
    db.versandweg.findMany({ where: { aktiv: true }, distinct: ["art"], select: { art: true } }),
    db.ausgehendeMail.findFirst({ select: { id: true } }),
    // Nur die Art des Endpunkts, ohne Key; die Regel ist dieselbe wie in src/server/ki/wirksam.ts, das hier nicht geladen wird.
    db.kiEndpunkt.count(),
    db.kiEndpunkt.findFirst({ where: { aktiv: true }, select: { art: true, basisUrl: true } }),
  ]);
  const wirksam = bestimmeWirksamenEndpunkt(kiAnzahl, kiAktiv, process.env);
  const ki = wirksam.quelle === "keine" ? null : wirksam.quelle === "umgebung" ? "fremd" : kiArtVon(wirksam.endpunkt);
  return {
    betreiber: betreiber
      ? {
          name: betreiber.name,
          anschrift: betreiber.anschrift,
          vertretenDurch: betreiber.vertretenDurch,
          email: betreiber.email,
          telefon: betreiber.telefon,
        }
      : null,
    gmail: verbindung ? "verbunden" : email ? "getrennt" : null,
    versand: wege.length > 0 ? { gmail: wege.some((w) => w.art === "GMAIL"), smtp: wege.some((w) => w.art === "SMTP") } : gesendet ? "frueher" : null,
    ki,
  };
}
