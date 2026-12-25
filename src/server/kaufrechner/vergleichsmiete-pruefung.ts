// Vergleichsmiete am Wohnobjekt bzw. an der Einheit speichern (Paket „kauf2“): Formularfelder → Prisma-Felder und
// Prüfung der Spanne zusammen mit den gespeicherten Werten (von ≤ bis, Mittelwert in der Spanne; die Datenbank prüft
// dasselbe per CHECK). Ein neu verknüpftes Dokument muss ein lesbarer Mietspiegel sein. Ohne eigene Rechteprüfung des
// Ortes – nur aus Diensten aufrufen, die das Schreibrecht am Ort schon geprüft haben.

import { verweisGewechselt } from "@/lib/dokumente/verweis";
import { spannenFehler } from "@/lib/mietrecht/vergleichsmiete";
import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich } from "@/server/access/sicht";
import type { Tx } from "@/server/db";

export interface VergleichsmieteDaten {
  vergleichsmieteVon?: number | null;
  vergleichsmieteBis?: number | null;
  vergleichsmieteMittel?: number | null;
  vergleichsmieteDokumentId?: string | null;
}

export interface VergleichsmieteGespeichert {
  vergleichsmieteVonCent: number | null;
  vergleichsmieteBisCent: number | null;
  vergleichsmieteMittelCent: number | null;
  vergleichsmieteDokumentId: string | null;
}

/** Euro-Felder des Formulars → Cent-Spalten; nicht übergebene bleiben weg. */
export function vergleichsmieteZuPrisma<T extends VergleichsmieteDaten>(daten: T) {
  const { vergleichsmieteVon, vergleichsmieteBis, vergleichsmieteMittel, ...rest } = daten;
  return {
    ...rest,
    ...(vergleichsmieteVon !== undefined ? { vergleichsmieteVonCent: vergleichsmieteVon } : {}),
    ...(vergleichsmieteBis !== undefined ? { vergleichsmieteBisCent: vergleichsmieteBis } : {}),
    ...(vergleichsmieteMittel !== undefined ? { vergleichsmieteMittelCent: vergleichsmieteMittel } : {}),
  };
}

/** Prüft die Spanne nach dem Ändern (gespeichert + neu) und das verknüpfte Dokument; wirft EingabeFehler. */
export async function pruefeVergleichsmiete(tx: Tx, akteur: Akteur, alt: VergleichsmieteGespeichert | null, daten: VergleichsmieteDaten) {
  const neu = {
    vonCent: daten.vergleichsmieteVon !== undefined ? daten.vergleichsmieteVon : (alt?.vergleichsmieteVonCent ?? null),
    bisCent: daten.vergleichsmieteBis !== undefined ? daten.vergleichsmieteBis : (alt?.vergleichsmieteBisCent ?? null),
    mittelCent: daten.vergleichsmieteMittel !== undefined ? daten.vergleichsmieteMittel : (alt?.vergleichsmieteMittelCent ?? null),
  };
  const fehler = spannenFehler(neu);
  if (fehler) throw new EingabeFehler({ vergleichsmieteVon: fehler }, fehler);
  const dokId = daten.vergleichsmieteDokumentId;
  if (verweisGewechselt(dokId, alt?.vergleichsmieteDokumentId)) {
    const bereich = dokumentBedingung(await ladeSicht(akteur));
    const dok = await tx.dokument.findFirst({ where: undBereich({ id: dokId }, bereich), select: { kategorie: true } });
    if (!dok || dok.kategorie !== "MIETSPIEGEL") {
      throw new EingabeFehler({ vergleichsmieteDokumentId: "Bitte ein Dokument der Kategorie Mietspiegel wählen." });
    }
  }
}
