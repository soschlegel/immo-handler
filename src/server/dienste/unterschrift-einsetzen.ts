// Unterschriftsbild in ein Schreiben einsetzen (Paket „unterschrift“): die Wahl für die Dialoge und der Einsetzer für die Server Actions.
//
// Regeln:
// 1. Nur per Klick eines Menschen: Den Einsetzer baut nur eine Server Action, wenn der Haken gesetzt ist, und gibt ihn dem Dienst des
//    Schreibens mit. REST, MCP und Worker laden diese Datei nicht (Wächter src/server/unterschrift/wege.test.ts); ein Feld in ihrer Eingabe
//    bewirkt nichts, weil die Dienste keines kennen.
// 2. Nur Schreiben, die es nach src/lib/unterschrift/arten.ts dürfen.
// 3. Nur, wenn das Schreiben genau einen Vermieter hat und der ein Eigentümer mit Bild ist (`einzigerEigentuemer`).
// 4. Nur wer das Bild auch sehen darf (Administratoren und mit dem Eigentümer verknüpfte Personen); für andere erscheint kein Haken.
// 5. Der Dialog schickt mit, wessen Bild er genannt hat. Hat der Vermieter inzwischen gewechselt, entsteht kein Schreiben.

import { artText, bildErlaubt, darfBildTragen, einzigerEigentuemer, type UnterschriftWahl } from "@/lib/unterschrift/arten";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfFuerEigentuemer, verlangeFuerEigentuemer, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { vermieterDerEinheit, vermieterDesObjekts } from "@/server/eigentum/wirksam";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";

export const MELDUNG_ART = "In dieses Schreiben setzt die App kein Unterschriftsbild ein.";
export const MELDUNG_VERMIETER = "Der Vermieter dieses Schreibens hat sich geändert. Bitte die Seite neu laden und den Haken zum Unterschriftsbild prüfen.";
export const MELDUNG_KEIN_BILD = "Das Unterschriftsbild gibt es nicht mehr. Bitte die Seite neu laden oder das Schreiben ohne Bild erzeugen.";

/** Wessen Bild sich an diesem Ort einsetzen lässt; null = kein Haken. Jede Person darf fragen, die den Ort sieht. */
export async function holeUnterschriftWahl(akteur: Akteur, ort: { wohnungId: string } | { wohnobjektId: string }): Promise<UnterschriftWahl | null> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, ort, "lesen");
  const { vermieter } = "wohnungId" in ort ? await vermieterDerEinheit(db, ort.wohnungId) : await vermieterDesObjekts(db, ort.wohnobjektId);
  const eigentuemerId = einzigerEigentuemer(vermieter);
  if (!eigentuemerId || !(await darfFuerEigentuemer(akteur, eigentuemerId))) return null;
  const u = await db.unterschriftsbild.findUnique({ where: { eigentuemerId }, select: { vorgaben: true } });
  return u && { eigentuemerId, name: vermieter[0].name, vertretenDurch: vermieter[0].vertretenDurch, vorgaben: u.vorgaben.filter(bildErlaubt) };
}

/** Nur für Server Actions: der Einsetzer, wenn der Haken gesetzt ist, sonst undefined (Schreiben ohne Bild). */
export function unterschriftEinsetzer(akteur: Akteur, wunsch: { einsetzen: boolean; eigentuemerId: string }): UnterschriftEinsetzer | undefined {
  if (!wunsch.einsetzen) return undefined;
  return {
    async lade(art, vermieter, vertrag) {
      verlangeWeb(akteur);
      verlangeSchreiben(akteur);
      if (!darfBildTragen(art, vertrag)) throw new RegelFehler(MELDUNG_ART);
      const eigentuemerId = einzigerEigentuemer(vermieter);
      if (!eigentuemerId || eigentuemerId !== wunsch.eigentuemerId) throw new RegelFehler(MELDUNG_VERMIETER);
      await verlangeFuerEigentuemer(akteur, eigentuemerId, MELDUNG_KEIN_BILD);
      const u = await db.unterschriftsbild.findUnique({ where: { eigentuemerId }, select: { sha256: true } });
      if (!u || !(await dateiVorhanden(u.sha256))) throw new NichtGefundenFehler(MELDUNG_KEIN_BILD);
      return {
        bild: new Uint8Array(await leseAbgelegteDatei(u.sha256)),
        vermerk: { unterschriftsbild: true, unterschriftVonEigentuemerId: eigentuemerId },
        async halteFest(tx, ziel) {
          const data = { mitUnterschriftsbild: true };
          if ("dokumentId" in ziel) await tx.dokument.update({ where: { id: ziel.dokumentId }, data });
          else await tx.interessentSchreiben.update({ where: { id: ziel.interessentSchreibenId }, data });
          await auditEintrag(tx, akteur, "einsetzen", "Unterschriftsbild", eigentuemerId, { schreiben: artText(art), ...ziel });
        },
      };
    },
  };
}

/** Haken und genannter Eigentümer aus einem Formular (das versteckte „nein“ steht vorweg). */
export function einsetzerAusFormular(akteur: Akteur, daten: FormData): UnterschriftEinsetzer | undefined {
  return unterschriftEinsetzer(akteur, { einsetzen: daten.getAll("unterschriftsbild").includes("ja"), eigentuemerId: String(daten.get("unterschriftVon") ?? "") });
}

/** Dasselbe für Formularseiten, die einfache Werte schicken. */
export function einsetzerAusWerten(akteur: Akteur, eingabe: Record<string, unknown>): UnterschriftEinsetzer | undefined {
  return unterschriftEinsetzer(akteur, { einsetzen: eingabe.unterschriftsbild === "ja", eigentuemerId: String(eingabe.unterschriftVon ?? "") });
}
