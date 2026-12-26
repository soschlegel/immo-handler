"use server";

// Dokumentenliste eines Orts (Paket „objektseite“): Nachladen beim Ausklappen (ohne `fuehreAus`, weil nichts gespeichert wird)
// und das gesammelte Übernehmen von Titelvorschlägen, die ein Mensch im Dialog angehakt hat.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { leseOrt } from "@/lib/dokument-ort";
import type { ListenDokument } from "@/lib/dokumente/listen-dokument";
import { formularDaten } from "@/lib/formular-daten";
import { verlangeAkteur } from "@/server/access/akteur";
import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { ergebnisMitHinweis, fuehreAus } from "@/server/aktion";
import { aendereDokument } from "@/server/dienste/dokumente";
import { ladeListenDokumente } from "@/server/dokumente/listen-dokumente";

/** Alle Dokumente der Liste; null, wenn der Ort fehlt oder nicht im Bereich liegt. */
export async function ladeDokumentlisteAktion(ortSchluessel: string): Promise<ListenDokument[] | null> {
  try {
    const ort = leseOrt({ ort: String(ortSchluessel) });
    return ort && (await ladeListenDokumente(await verlangeAkteur(), ort));
  } catch (fehler) {
    if (!(fehler instanceof ZugriffsFehler)) console.error(fehler);
    return null;
  }
}

/**
 * Übernimmt die angehakten Titel. Jedes Dokument für sich (eigene Version, eigener Eintrag im Protokoll): Lässt sich eines
 * nicht speichern (z. B. inzwischen geändert), bleibt nur dieses stehen, und die Rückmeldung nennt die Zahl.
 */
export async function uebernimmTitelAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const { titel } = formularDaten(daten) as { titel?: Record<string, string>[] };
  const gewaehlt = (Array.isArray(titel) ? titel : []).filter((t) => t.an === "ja").slice(0, 100);
  return ergebnisMitHinweis(
    await fuehreAus(async (akteur) => {
      if (gewaehlt.length === 0) throw new EingabeFehler({}, "Bitte mindestens einen Titel anhaken.");
      const leer = gewaehlt.find((t) => !t.titel?.trim() || t.titel.trim().length > 200);
      if (leer) throw new EingabeFehler({}, "Jeder angehakte Titel braucht 1 bis 200 Zeichen.");
      let fertig = 0;
      for (const t of gewaehlt) {
        try {
          await aendereDokument(akteur, t.id, t.version, { titel: t.titel, kategorie: t.kategorie, datum: t.datum, notiz: t.notiz });
          fertig++;
        } catch (fehler) {
          if (!(fehler instanceof ZugriffsFehler)) throw fehler;
        }
      }
      return fertig;
    }),
    (fertig) => {
      const rest = gewaehlt.length - fertig;
      return `${fertig === 1 ? "1 Titel" : `${fertig} Titel`} übernommen${rest > 0 ? `, ${rest} nicht (inzwischen geändert)` : ""}`;
    },
  );
}
