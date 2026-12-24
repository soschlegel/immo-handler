// Abschreibungsreihen (Paket „steuer“) am Wohnobjekt oder an einer Einheit: genau ein Ort, nach dem Anlegen fest.
// Lesen ab VIEWER, Anlegen und Ändern ab EDITOR (auch über Keys: REST/MCP-Art „abschreibungen“), Löschen als
// Unterangabe (ab EDITOR über die Web-Sitzung, nie über Keys). Die Rechnung je Jahr steht in
// `src/lib/steuer/abschreibung.ts`; gespeichert werden nur die Stammdaten. Sicht wie bei Darlehen und Buchungen.

// Paket „steuer2“: Eine Reihe ist ein Gebäude oder ein bewegliches Wirtschaftsgut (`art`, nach dem Anlegen fest), optional
// mit Beleg (Dokument desselben Orts, Regel wie bei Buchungen).

import { afaRegel, afaVorgabeBp, AFA_STAND } from "@/lib/kaufrechner/afa";
import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { belegBedingung, finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, verlangeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { setzeOhneAbschreibungZurueck } from "./ohne-abschreibung";
import { abschreibungSchema } from "./steuer-schemata";

const UNBEKANNT = "Diese Abschreibungsreihe gibt es nicht.";

export const MELDUNG_ART_FEST = "Die Art (Gebäude oder bewegliches Wirtschaftsgut) steht nach dem Anlegen fest. Bitte löschen und neu anlegen.";
const MELDUNG_BELEG = "Dieser Beleg gehört nicht zu diesem Ort.";

/** Beleg am selben Ort (unbekannte Ids gelten als „gehört nicht dazu“). */
async function pruefeBeleg(tx: Tx, ort: FinanzOrt, dokumentId: string | null | undefined) {
  if (!dokumentId) return;
  const dok = await tx.dokument.findFirst({ where: { id: dokumentId, ...belegBedingung(ort) }, select: { id: true } });
  if (!dok) throw new EingabeFehler({ dokumentId: MELDUNG_BELEG });
}

const MIT_ORT = {
  dokument: { select: { id: true, titel: true } },
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;

/** Reihen, optional genau eines Orts (ohne die Einheiten eines Objekts); ohne Ort nur Bestand. Nach Beginn. */
export async function listeAbschreibungen(akteur: Akteur, filter: { ort?: FinanzOrt } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  if (filter.ort) await verlangeFinanzOrt(akteur, filter.ort, "lesen");
  const where = undBereich(filter.ort ? finanzOrtFelder(filter.ort) : BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.abschreibung.count({ where }));
  return db.abschreibung.findMany({ where, include: MIT_ORT, orderBy: [{ beginn: "asc" }, { erstelltAm: "asc" }, { id: "asc" }], ...blattAbfrage(blatt) });
}

/** AuditLog: Satz bzw. Nutzungsdauer. */
const grundlage = (a: { satzBp: number; nutzungsdauerJahre: number | null }) => (a.nutzungsdauerJahre !== null ? { nutzungsdauerJahre: a.nutzungsdauerJahre } : { satzBp: a.satzBp });

export async function holeAbschreibung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const a = await db.abschreibung.findUnique({ where: { id }, include: MIT_ORT });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, a, "lesen", UNBEKANNT);
  return a;
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeAbschreibungAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(abschreibungSchema, eingabe);
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return db.$transaction(async (tx) => {
    await pruefeFinanzOrt(tx, ort);
    await pruefeBeleg(tx, ort, daten.dokumentId);
    const a = await tx.abschreibung.create({ data: { ...daten, ...finanzOrtFelder(ort) } });
    await auditEintrag(tx, akteur, "anlegen", "Abschreibung", a.id, { ...finanzOrtFelder(ort), art: a.art, bemessungCent: a.bemessungCent, ...grundlage(a) });
    // Paket „hinweise“: „Bewusst ohne Abschreibung“ verliert mit der Gebäude-Reihe seine Wirkung und wird zurückgesetzt.
    if (a.art === "GEBAEUDE") await setzeOhneAbschreibungZurueck(tx, akteur, ort);
    return a;
  });
}

/** Ersetzt alle Felder außer dem Ort. */
export async function aendereAbschreibung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(abschreibungSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.abschreibung.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, art: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    if (alt.art !== daten.art) throw new EingabeFehler({ art: MELDUNG_ART_FEST }, MELDUNG_ART_FEST);
    await pruefeBeleg(tx, finanzOrtVon(alt), daten.dokumentId);
    const { count } = await tx.abschreibung.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.abschreibung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Abschreibung", id, { felder: Object.keys(daten), bemessungCent: daten.bemessungCent, ...grundlage(daten) });
    return tx.abschreibung.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheAbschreibung(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const a = await tx.abschreibung.findUnique({ where: { id } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, a, "aendern", UNBEKANNT);
    await tx.abschreibung.delete({ where: { id } });
    const ort = finanzOrtVon(a);
    await auditEintrag(tx, akteur, "loeschen", "Abschreibung", id, { ...finanzOrtFelder(ort), bemessungCent: a.bemessungCent });
    return ort;
  });
}

/**
 * Vorbelegung für das Formular an einem Ort ohne Kaufszenario: Satz aus dem Baujahr des Objekts (`afaVorgabeBp`,
 * Stand `AFA_STAND`), Beginn = Kaufdatum der Einheit. Die Bemessungsgrundlage kennt nur der Anwender (Gebäudeanteil).
 */
export async function abschreibungVorgabe(akteur: Akteur, ort: FinanzOrt) {
  verlangeLesen(akteur);
  await verlangeFinanzOrt(akteur, ort, "lesen");
  const objekt =
    ort.art === "wohnobjekt"
      ? await db.wohnobjekt.findUnique({ where: { id: ort.id }, select: { baujahr: true } })
      : (await db.wohnung.findUnique({ where: { id: ort.id }, select: { wohnobjekt: { select: { baujahr: true } } } }))?.wohnobjekt;
  const kauf = ort.art === "wohnung" ? await db.wohnung.findUnique({ where: { id: ort.id }, select: { kaufdatum: true, kaufpreisCent: true } }) : null;
  const baujahr = objekt?.baujahr ?? null;
  const regel = afaRegel(baujahr);
  return {
    satzBp: afaVorgabeBp(baujahr),
    satzText: regel ? `${regel.text} (Baujahr ${baujahr}; § 7 Abs. 4 EStG, Stand ${AFA_STAND})` : `Baujahr unbekannt: 2 % angenommen (§ 7 Abs. 4 EStG, Stand ${AFA_STAND})`,
    beginn: kauf?.kaufdatum ?? null,
    kaufpreisCent: kauf?.kaufpreisCent ?? null,
  };
}
