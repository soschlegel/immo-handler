// Einen Nachweis eines Interessenten prüfen und ablegen (Paket „nachweis“): ein Weg für beide Seiten, den öffentlichen Link
// (interessentenportal.ts) und die Verwaltung (interessenten-nachweise.ts). Ohne Akteur: Rechte, Link und Stand prüfen die Aufrufer, vorab
// und in `pruefe` noch einmal unter ihrer Sperre. Es entsteht nur eine Zeile in `InteressentUnterlage`: kein Dokument, kein Auftrag für
// Texterkennung oder KI.
//
// Nutzt sharp (über unterlagen.ts): nicht aus Dateien importieren, die der Worker lädt.

import { MAX_UNTERLAGEN, type UnterlageArt } from "@/lib/interessenten/arten";
import { unterlageName } from "@/lib/interessenten/unterlage-name";
import { istMieterImage } from "@/lib/mieter-image";
import { RegelFehler } from "@/server/access/fehler";
import { oeffentlicherEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { raeumeDateiAuf, sperreDatei } from "@/server/dienste/dokument-ablage";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { mitEingangVermerk, pruefeEingangPlatz } from "@/server/mieter-eingang";
import { legeDateiAb } from "@/server/speicher";
import { bereiteUnterlageAuf, pruefeUnterlageAuswahl } from "./unterlagen";

export interface UnterlageZiel {
  interessentId: string;
  /** Link, über den die Person hochlädt; null = die Verwaltung */
  linkId: string | null;
  art: UnterlageArt;
}

/** Höchstens `MAX_UNTERLAGEN` je Link und ebenso viele der Verwaltung je Interessent. */
async function pruefeAnzahl(client: Tx | typeof db, z: UnterlageZiel) {
  const vorhanden = await client.interessentUnterlage.count({ where: { interessentId: z.interessentId, linkId: z.linkId } });
  if (vorhanden >= MAX_UNTERLAGEN) throw new RegelFehler(`Es sind schon ${MAX_UNTERLAGEN} Dateien hochgeladen. Bitte zuerst eine entfernen.`, "datei");
}

/**
 * `pruefe` sperrt und prüft zu Beginn der Transaktion, `danach` schreibt Vermerke und AuditLog. Im Mieter-Image muss dazu im Eingang Platz sein
 * (src/server/mieter-eingang.ts).
 */
export async function legeUnterlageAn(z: UnterlageZiel, quellen: readonly DateiQuelle[], o: { pruefe: (tx: Tx) => Promise<unknown>; danach: (tx: Tx) => Promise<unknown> }): Promise<void> {
  await mitEingangVermerk(
    (aktion) => oeffentlicherEintrag(db, aktion, "Interessent", z.interessentId, z.linkId ? { linkId: z.linkId } : {}),
    () => legeAn(z, quellen, o),
  );
}

async function legeAn(z: UnterlageZiel, quellen: readonly DateiQuelle[], o: { pruefe: (tx: Tx) => Promise<unknown>; danach: (tx: Tx) => Promise<unknown> }): Promise<void> {
  // Große Fotos nur von der Verwaltung (Paket „kleinkram“)
  const grosseFotos = z.linkId === null;
  const quelle = pruefeUnterlageAuswahl(quellen, grosseFotos);
  const absender = { art: "interessent", id: z.interessentId } as const;
  await pruefeAnzahl(db, z);
  await pruefeEingangPlatz(db, absender, 0);
  const fertig = await bereiteUnterlageAuf(quelle, grosseFotos);
  try {
    await db.$transaction(
      async (tx) => {
        await o.pruefe(tx);
        await pruefeAnzahl(tx, z);
        await pruefeEingangPlatz(tx, absender, fertig.inhalt.length);
        await sperreDatei(tx, fertig.hash);
        await legeDateiAb(fertig.inhalt);
        const nr = (await tx.interessentUnterlage.count({ where: { interessentId: z.interessentId, art: z.art } })) + 1;
        await tx.interessentUnterlage.create({ data: { ...z, dateiname: unterlageName(z.art, nr, fertig.mimeTyp), mimeTyp: fertig.mimeTyp, groesse: fertig.inhalt.length, sha256: fertig.hash, imEingang: istMieterImage() }, select: { id: true } });
        await o.danach(tx);
      },
      { timeout: 20_000 },
    );
  } catch (fehler) {
    await raeumeDateiAuf(fertig.hash);
    throw fehler;
  }
}
