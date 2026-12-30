// Platz im Eingang des Mieter-Images (Paket „luecken3“): begrenzt, was Mieter und Interessenten hochladen, bis die Verwaltung es übernommen hat –
// je Absender (Mietverhältnis bzw. Interessent) und insgesamt. Nur im Mieter-Image; in der Verwaltung liegt nichts im Eingang.
//
// - Gerechnet wird aus den Größen in der Datenbank über die Funktion `mieter_eingang_bytes` (Migration luecken3): Die Rolle des Mieter-Images darf
//   weder `groesse` noch `imEingang` lesen und bekommt nur zwei Summen. Übernommenes und Abgelehntes zählt nicht mehr.
// - Geprüft wird vor der teuren Aufbereitung (`neu` 0: ist schon alles voll?) und in der Transaktion mit den fertigen Größen, vor dem Ablegen.
// - Gleichzeitige Uploads: Je Absender gilt die Grenze genau, weil die Aufrufer schon je Mietverhältnis bzw. Interessent sperren. Insgesamt sehen
//   parallele Transaktionen einander nicht; darüber hinaus kommt höchstens, was gleichzeitig läuft (Verbindungen des Prozesses mal ein Upload, also
//   25 MB Fotos bzw. ein Nachweis). Eine Sperre über alle Absender wäre teurer: Ein langsamer Upload hielte alle anderen auf.
// - Ein Vermerk im AuditLog (höchstens einer je Stunde und Grenze) ist der Anlass für den Hinweis der Verwaltung (erinnerungen/anlaesse/mieter-eingang.ts).

import { EINGANG_ABSENDER_VOLL, EINGANG_VOLL, eingangGrenzen } from "@/lib/mieter-eingang";
import { istMieterImage } from "@/lib/mieter-image";
import { RegelFehler } from "@/server/access/fehler";
import { db, type Tx } from "@/server/db";

export type EingangAbsender = { art: "mietverhaeltnis" | "interessent"; id: string };

const VERMERK_ABSTAND_MS = 60 * 60 * 1000;
const MELDUNG = {
  mietverhaeltnis: "Der Speicher für neue Dateien ist gerade voll. Bitte senden Sie den Text ohne Fotos und geben Sie Ihrem Vermieter Bescheid.",
  interessent: "Der Speicher für neue Dateien ist gerade voll. Bitte melden Sie sich beim Vermieter und versuchen Sie es später noch einmal.",
} as const;

export class EingangVollFehler extends RegelFehler {
  constructor(
    readonly aktion: typeof EINGANG_VOLL | typeof EINGANG_ABSENDER_VOLL,
    absender: EingangAbsender,
  ) {
    super(MELDUNG[absender.art], absender.art === "mietverhaeltnis" ? "fotos" : "datei");
  }
}

/** Wirft `EingangVollFehler`, wenn `neu` weitere Bytes nicht mehr passen; `neu` 0: wenn schon jetzt nichts mehr passt. */
export async function pruefeEingangPlatz(client: Tx | typeof db, absender: EingangAbsender, neu: number): Promise<void> {
  if (!istMieterImage()) return;
  const [z] = await client.$queryRaw<{ gesamt: bigint; absender: bigint }[]>`SELECT gesamt, absender FROM mieter_eingang_bytes(${absender.art}, ${absender.id})`;
  if (!z) throw new Error("Belegung des Eingangs nicht ermittelt.");
  const grenzen = eingangGrenzen();
  const mindestens = Math.max(1, neu);
  if (Number(z.absender) + mindestens > grenzen.jeAbsenderBytes) throw new EingangVollFehler(EINGANG_ABSENDER_VOLL, absender);
  if (Number(z.gesamt) + mindestens > grenzen.gesamtBytes) throw new EingangVollFehler(EINGANG_VOLL, absender);
}

/**
 * Führt einen Upload aus und hält fest, wenn er am Platz scheitert. Der Vermerk entsteht außerhalb der Transaktion des Uploads, die dann schon
 * zurückgerollt ist; scheitert er selbst, bekommt der Absender trotzdem die Meldung zum Platz.
 */
export async function mitEingangVermerk<T>(vermerke: (aktion: string) => Promise<void>, arbeit: () => Promise<T>): Promise<T> {
  try {
    return await arbeit();
  } catch (fehler) {
    if (fehler instanceof EingangVollFehler) {
      try {
        const seit = new Date(Date.now() - VERMERK_ABSTAND_MS);
        if ((await db.auditLog.count({ where: { aktion: fehler.aktion, zeitpunkt: { gt: seit } } })) === 0) await vermerke(fehler.aktion);
      } catch (f) {
        console.error("Voller Eingang nicht vermerkt:", f instanceof Error ? f.message : f);
      }
    }
    throw fehler;
  }
}
