"use server";

// Paket „vorgang“: Auswahl für das Feld „Vorgang“ (ohne `fuehreAus`, weil nichts gespeichert wird) und Zuordnen, Lösen, Hochladen am Vorgang
// selbst. Rechte und Regeln prüft der Dienst.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { VorgangEintragArt, VorgangsAuswahl } from "@/lib/vorgang/auswahl";
import { verlangeAkteur } from "@/server/access/akteur";
import { ZugriffsFehler } from "@/server/access/fehler";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { legeVorgangsDokumentAn, loeseVonVorgang, ordneVorgangZu, vorgangsAuswahl } from "@/server/dienste/vorgaenge";
import { dateienAus } from "@/server/formular-dateien";

/** Vorgänge zur Wahl für Ort und Eintrag; null, wenn es sie nicht gibt oder die Person sie nicht ändern darf. */
export async function ladeVorgaengeAktion(o: { ort: string; eintrag: { art: VorgangEintragArt; id: string } | null; auchErledigte: boolean }): Promise<VorgangsAuswahl | null> {
  try {
    const art = o.eintrag?.art;
    const eintrag = o.eintrag && (art === "email" || art === "dokument" || art === "eingang") ? { art, id: String(o.eintrag.id) } : null;
    return await vorgangsAuswahl(await verlangeAkteur(), { ort: String(o.ort ?? ""), eintrag, auchErledigte: o.auchErledigte === true });
  } catch (fehler) {
    if (!(fehler instanceof ZugriffsFehler)) console.error(fehler);
    return null;
  }
}

/** Felder: `vorgang` („art:id“), `eintragArt` („email“ oder „dokument“) und je Art `emailId` bzw. `dokumentId`. */
const eintrag = (daten: FormData) => [text(daten, "eintragArt"), text(daten, text(daten, "eintragArt") === "email" ? "emailId" : "dokumentId")] as const;

export async function ordneVorgangZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ordneVorgangZu(akteur, text(daten, "vorgang"), ...eintrag(daten))));
}

export async function loeseVonVorgangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeseVonVorgang(akteur, text(daten, "vorgang"), ...eintrag(daten))));
}

export async function legeVorgangsDokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = formularDaten(daten);
  return ergebnis(
    await fuehreAus(async (akteur) =>
      legeVorgangsDokumentAn(akteur, text(daten, "vorgang"), eingabe, await alsEineDatei(akteur, dateienAus(daten, "datei"), { titel: text(daten, "titel"), kategorie: eingabe.kategorie })),
    ),
  );
}
