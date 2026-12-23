// KI-Vorschläge an der Abrechnung: je ausgewertetem Dokument ein eigener Vorschlag, der einzeln nach
// Bestätigung übernommen wird (Entwurf Abschnitt 7, Paket „Abrechnungsteile“).

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { nachRolleSortiert, type AbrechnungsRolle } from "@/lib/abrechnungs-rolle";
import type { KiGrundlage } from "@/lib/ki-grundlage";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { planeUebernahme, type AbrechnungsKopf, type UebernahmePlan, type VorhandenerPosten } from "@/server/ki/uebernahme";
import { kiErgebnisZuVorschlag, leseKiErgebnis, type AbrechnungsVorschlag } from "@/server/ki/vorschlag";
import { verlangeNichtFest } from "./abrechnung-fest";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

export interface KiVorschlagEintrag {
  dokumentId: string;
  titel: string;
  zusammenfassung: string | null;
  /** Am Dokument gesetzte Rolle. */
  rolle: AbrechnungsRolle | null;
  /** Von der KI erkannte Rolle, wenn sie von der gesetzten abweicht (nur Vorschlag). */
  erkannteRolle: AbrechnungsRolle | null;
  vorschlag: AbrechnungsVorschlag;
  /** Was „Übernehmen“ jetzt ändern würde. */
  plan: UebernahmePlan;
  /** Was die KI bekam (TEXTERKENNUNG: nur den erkannten Text, Hinweis in der Oberfläche). */
  grundlage: KiGrundlage | null;
}

const ABRECHNUNG_AUSWAHL = {
  art: true,
  status: true,
  version: true,
  zeitraumVon: true,
  zeitraumBis: true,
  gesamtCent: true,
  umlagefaehigCent: true,
  nichtUmlagefaehigCent: true,
  vorauszahlungenCent: true,
  ergebnisCent: true,
  messdienst: true,
  co2KostenCent: true,
  co2AnteilVermieterProzent: true,
  co2AnteilVermieterCent: true,
  ruecklageZufuehrungCent: true,
  ruecklageEntnahmeCent: true,
  posten: {
    select: { id: true, bezeichnung: true, betragCent: true, umlagefaehig: true, schluessel: true, dokumentId: true, reihenfolge: true },
    orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }],
  },
} satisfies Prisma.AbrechnungSelect;

async function ladeStand(tx: Tx, id: string) {
  const a = await tx.abrechnung.findUnique({ where: { id }, select: ABRECHNUNG_AUSWAHL });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  const kopf: AbrechnungsKopf = {
    zeitraumVon: a.zeitraumVon,
    zeitraumBis: a.zeitraumBis,
    gesamtCent: a.gesamtCent,
    umlagefaehigCent: a.umlagefaehigCent,
    nichtUmlagefaehigCent: a.nichtUmlagefaehigCent,
    vorauszahlungenCent: a.vorauszahlungenCent,
    ergebnisCent: a.ergebnisCent,
    messdienst: a.messdienst,
    co2KostenCent: a.co2KostenCent,
    co2AnteilVermieterProzent: a.co2AnteilVermieterProzent?.toString() ?? null,
    co2AnteilVermieterCent: a.co2AnteilVermieterCent,
    ruecklageZufuehrungCent: a.ruecklageZufuehrungCent,
    ruecklageEntnahmeCent: a.ruecklageEntnahmeCent,
  };
  return { art: a.art, status: a.status, kopf, posten: a.posten satisfies VorhandenerPosten[] };
}

/** Je fertig ausgewertetem Dokument der Abrechnung ein Vorschlag mit Vorschau der Änderungen (nach Rolle sortiert). */
export async function kiVorschlaegeFuerAbrechnung(akteur: Akteur, abrechnungId: string): Promise<KiVorschlagEintrag[]> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId }, "lesen", UNBEKANNT);
  const stand = await ladeStand(db, abrechnungId);
  const dokumente = await db.dokument.findMany({
    where: { abrechnungId, kiStatus: "FERTIG" },
    select: { id: true, titel: true, kiErgebnis: true, kiZusammenfassung: true, abrechnungsRolle: true, kiGrundlage: true },
    orderBy: { erstelltAm: "asc" },
  });
  const ergebnis: KiVorschlagEintrag[] = [];
  for (const d of nachRolleSortiert(dokumente)) {
    const ki = leseKiErgebnis(d.kiErgebnis);
    if (!ki) continue;
    const vorschlag = kiErgebnisZuVorschlag(ki);
    ergebnis.push({
      dokumentId: d.id,
      titel: d.titel,
      zusammenfassung: d.kiZusammenfassung,
      rolle: d.abrechnungsRolle,
      erkannteRolle: vorschlag.dokumentArt && vorschlag.dokumentArt !== d.abrechnungsRolle ? vorschlag.dokumentArt : null,
      vorschlag,
      plan: planeUebernahme(stand.art, stand.kopf, stand.posten, d.id, d.abrechnungsRolle, vorschlag),
      grundlage: d.kiGrundlage,
    });
  }
  return ergebnis;
}

const jaNein = z
  .union([z.boolean(), z.string()])
  .nullish()
  .transform((w) => w === true || w === "on" || w === "true" || w === "ja");

const uebernehmenSchema = z.object({
  dokumentId: z.string({ error: "Dokument fehlt." }).trim().min(1, "Dokument fehlt.").max(50),
  postenErsetzen: jaNein,
  /** Die von der KI erkannte Rolle zugleich am Dokument setzen (nur wenn es noch keine hat). */
  rolleSetzen: jaNein,
});

/**
 * Übernimmt den KI-Vorschlag eines Dokuments: nur die Kopf-Felder seiner Rolle und seine eigenen Posten.
 * Posten anderer Dokumente und von Hand angelegte bleiben; eigene Posten werden erst nach Bestätigung
 * (`postenErsetzen`) ersetzt. An einer versendeten Nebenkostenabrechnung abgelehnt (Paket „sperre2“). Summen und Ergebnis werden danach aus allen Posten neu vorgeschlagen.
 */
export async function uebernimmKiVorschlag(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { dokumentId, postenErsetzen, rolleSetzen } = pruefe(uebernehmenSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId: id }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const stand = await ladeStand(tx, id);
    verlangeNichtFest(stand);
    const dok = await tx.dokument.findUnique({
      where: { id: dokumentId },
      select: { abrechnungId: true, kiStatus: true, kiErgebnis: true, abrechnungsRolle: true },
    });
    if (!dok || dok.abrechnungId !== id) throw new NichtGefundenFehler("Dieses Dokument gehört nicht zur Abrechnung.");
    const ki = dok.kiStatus === "FERTIG" ? leseKiErgebnis(dok.kiErgebnis) : null;
    if (!ki) throw new RegelFehler("Für dieses Dokument liegt kein KI-Ergebnis vor.");
    const v = kiErgebnisZuVorschlag(ki);

    let rolle = dok.abrechnungsRolle;
    const rolleNeu = rolleSetzen && !rolle && v.dokumentArt ? v.dokumentArt : null;
    if (rolleNeu) rolle = rolleNeu;

    const plan = planeUebernahme(stand.art, stand.kopf, stand.posten, dokumentId, rolle, v);
    if (plan.rueckfrage && !postenErsetzen) {
      throw new RegelFehler(
        `Aus diesem Dokument stammen schon ${plan.entfernt.length} Posten. Bitte bestätigen, dass sie ersetzt werden.`,
        "postenErsetzen",
      );
    }
    if (plan.co2Fehler) throw new RegelFehler(plan.co2Fehler);

    const { count } = await tx.abrechnung.updateMany({ where: { id, version }, data: { ...plan.kopf, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);

    if (plan.neu.length > 0) {
      await tx.abrechnungsposten.deleteMany({ where: { id: { in: plan.entfernt.map((p) => p.id) }, abrechnungId: id } });
      const neueIds: string[] = [];
      for (const p of plan.neu) {
        const angelegt = await tx.abrechnungsposten.create({ data: { ...p, reihenfolge: 0, abrechnungId: id, dokumentId } });
        neueIds.push(angelegt.id);
      }
      const alteReihenfolge = new Map(stand.posten.map((p) => [p.id, p.reihenfolge]));
      for (const [i, platz] of plan.reihenfolge.entries()) {
        if ("neu" in platz) await tx.abrechnungsposten.update({ where: { id: neueIds[platz.neu] }, data: { reihenfolge: i } });
        else if (alteReihenfolge.get(platz.id) !== i) {
          await tx.abrechnungsposten.update({ where: { id: platz.id }, data: { reihenfolge: i } });
        }
      }
    }
    if (rolleNeu) {
      await tx.dokument.update({ where: { id: dokumentId }, data: { abrechnungsRolle: rolleNeu, version: { increment: 1 } } });
    }

    await auditEintrag(tx, akteur, "ki_uebernehmen", "Abrechnung", id, {
      dokumentId,
      art: plan.art,
      felder: plan.aenderungen.map((a) => a.feld),
      postenEntfernt: plan.neu.length > 0 ? plan.entfernt.length : 0,
      postenNeu: plan.neu.length,
      ...(rolleNeu ? { rolleGesetzt: rolleNeu } : {}),
    });
    return tx.abrechnung.findUniqueOrThrow({ where: { id } });
  });
}
