// Zuordnung eines Kontakts zu Wohnobjekten ändern (Paket „kontakte“): zuordnen, lösen, Freigabe für Mieter je Objekt.
//
// Verlangt wird das Recht, den Kontakt zu ändern (kontakte.ts), UND das Recht zum Ändern am betroffenen Objekt. Damit gilt:
// - Einen allgemeinen Kontakt ordnet nur ein Administrator einem Objekt zu; er ist danach nicht mehr allgemein.
// - Die letzte Zuordnung löst nur ein Administrator: Der Kontakt wird dadurch allgemein und für alle sichtbar.
// - Niemand gibt einen Kontakt für Mieter eines Objekts frei, das er nicht bearbeitet.
// Alles nur über die Web-Sitzung (nicht über REST oder MCP). Aufgaben und Schäden, an denen der Kontakt schon steht, bleiben.

import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { auswahlObjektBedingung } from "@/server/access/bestand";
import { ladeSicht, undBereich, verlangeWohnobjekt, wohnobjektBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { fuehreZuordnungNach, sperreKontakt } from "@/server/kontakte/zuordnung";
import { z } from "zod";
import { freigabeOpt } from "./dokument-schemata";
import { ortExistiert } from "./finanz-ort";
import { pruefe } from "./gemeinsam";
import { UNBEKANNT_KONTAKT, verlangeKontakt } from "./kontakte";

export const MELDUNG_NUR_WEB_ZUORDNUNG = "Zuordnungen und Freigaben eines Kontakts ändert nur ein Mensch in der Web-Oberfläche.";
export const MELDUNG_AM_MIETVERHAELTNIS = "Dieser Kontakt gehört zu einem Mietverhältnis und lässt sich keinem Objekt zuordnen.";
export const MELDUNG_LETZTE_ZUORDNUNG =
  "Das ist das einzige Objekt dieses Kontakts. Ohne Objekt gilt er allgemein und ist für alle sichtbar; das entscheidet ein Administrator. Wird er nicht mehr gebraucht, löschen Sie ihn.";

const freigabeSchema = z.object({ fuerMieter: freigabeOpt().transform((w) => w ?? false) });

/** Objekte, denen die Person einen Kontakt zuordnen darf (Bestand und Kaufkandidaten), nach Name. */
export async function kontaktObjektAuswahl(akteur: Akteur): Promise<{ id: string; name: string }[]> {
  verlangeSchreiben(akteur);
  const s = await ladeSicht(akteur);
  return db.wohnobjekt.findMany({ where: undBereich(auswahlObjektBedingung(true), wohnobjektBedingung(s, "aendern")), select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
}

async function mitKontakt(akteur: Akteur, id: string, wohnobjektId: string, tu: (tx: Tx, k: NonNullable<Awaited<ReturnType<typeof sperreKontakt>>>) => Promise<{ aktion: string; details: object } | null>) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_ZUORDNUNG);
  await db.$transaction(async (tx) => {
    const k = await sperreKontakt(tx, id);
    if (!k) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
    await verlangeKontakt(akteur, id, "aendern", tx);
    await verlangeWohnobjekt(akteur, wohnobjektId, "aendern", ortGibtEsNicht("wohnobjekt"));
    const getan = await tu(tx, k);
    if (!getan) return;
    await fuehreZuordnungNach(tx, id);
    await auditEintrag(tx, akteur, getan.aktion, "Kontakt", id, { wohnobjektId, name: k.name || k.firma, ...getan.details });
  });
}

/** Ordnet den Kontakt einem weiteren Objekt zu; ist er dort schon, geschieht nichts. */
export async function ordneKontaktZu(akteur: Akteur, id: string, wohnobjektId: string, eingabe: unknown = {}): Promise<void> {
  const { fuerMieter } = pruefe(freigabeSchema, eingabe);
  await mitKontakt(akteur, id, wohnobjektId, async (tx, k) => {
    if (k.mietverhaeltnisId) throw new RegelFehler(MELDUNG_AM_MIETVERHAELTNIS);
    if (!(await ortExistiert(tx, "wohnobjekt", wohnobjektId))) throw new NichtGefundenFehler(ortGibtEsNicht("wohnobjekt"));
    if (k.objekte.some((o) => o.wohnobjektId === wohnobjektId)) return null;
    await tx.kontaktObjekt.create({ data: { kontaktId: id, wohnobjektId, fuerMieter } });
    return { aktion: "zuordnen", details: { fuerMieter, ...(k.objekte.length === 0 ? { vorherAllgemein: true } : {}) } };
  });
}

/** Löst den Kontakt von einem Objekt; ohne weitere Zuordnung wird er allgemein (nur ADMIN). */
export async function loeseKontaktVonObjekt(akteur: Akteur, id: string, wohnobjektId: string): Promise<void> {
  await mitKontakt(akteur, id, wohnobjektId, async (tx, k) => {
    if (!k.objekte.some((o) => o.wohnobjektId === wohnobjektId)) throw new NichtGefundenFehler("Der Kontakt ist diesem Objekt nicht zugeordnet.");
    const letzte = k.objekte.length === 1;
    if (letzte && !darfVerwalten(akteur)) throw new VerbotenFehler(MELDUNG_LETZTE_ZUORDNUNG);
    await tx.kontaktObjekt.delete({ where: { kontaktId_wohnobjektId: { kontaktId: id, wohnobjektId } } });
    return { aktion: "loesen", details: letzte ? { jetztAllgemein: true } : {} };
  });
}

/** Zeigt den Kontakt den Mietern dieses Objekts (oder nicht mehr). */
export async function setzeKontaktFreigabe(akteur: Akteur, id: string, wohnobjektId: string, eingabe: unknown): Promise<void> {
  const { fuerMieter } = pruefe(freigabeSchema, eingabe);
  await mitKontakt(akteur, id, wohnobjektId, async (tx, k) => {
    const alt = k.objekte.find((o) => o.wohnobjektId === wohnobjektId);
    if (!alt) throw new NichtGefundenFehler("Der Kontakt ist diesem Objekt nicht zugeordnet.");
    if (alt.fuerMieter === fuerMieter) return null;
    await tx.kontaktObjekt.update({ where: { kontaktId_wohnobjektId: { kontaktId: id, wohnobjektId } }, data: { fuerMieter } });
    return { aktion: "freigabe", details: { fuerMieter } };
  });
}
