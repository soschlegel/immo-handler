// Grundsteuer als Posten einer Nebenkostenabrechnung (Paket „Aufgaben und Verträge“, Nacharbeit; vom Eigentümer
// „als Vorschlag“ gewählt): Gibt es für die Wohnung eine Grundsteuer im Jahr der Abrechnung, bietet die Seite sie an;
// übernommen bzw. aktualisiert wird erst auf Knopfdruck. Der Posten merkt sich seine Herkunft (`grundsteuerId`).
// Steht schon ein von Hand angelegter Posten „Grundsteuer“ (ohne Herkunft) in der Abrechnung, wird er verknüpft statt
// ein zweiter angelegt (Paket „schnell“: sonst stand die Grundsteuer doppelt in der Summe).

import { co2AnteilWirksam, ergebnisVorschlag, summenAusPosten } from "@/lib/abrechnung";
import { GRUNDSTEUER_BEZEICHNUNG, grundsteuerAnteil, type GrundsteuerAnteil } from "@/lib/grundsteuer-anteil";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { verlangeNichtFest } from "./abrechnung-fest";
import { pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

export interface GrundsteuerVorschlag {
  grundsteuerId: string;
  jahr: number;
  jahresbetragCent: number;
  anteil: GrundsteuerAnteil;
  /** Posten, der schon aus dieser Grundsteuer stammt (bzw. bei „verknuepfen“ der von Hand angelegte) */
  posten: { id: string; betragCent: number; bezeichnung: string } | null;
  /**
   * „uebernehmen“ ohne Posten, „verknuepfen“ bei einem von Hand angelegten Posten „Grundsteuer“ ohne Herkunft,
   * „aktualisieren“ bei anderem Betrag, null wenn der Posten aktuell ist
   */
  aktion: "uebernehmen" | "verknuepfen" | "aktualisieren" | null;
}

/** Bezeichnung eines von Hand angelegten Postens, der die Grundsteuer meint (ohne Groß-/Kleinschreibung, getrimmt). */
function meintGrundsteuer(bezeichnung: string): boolean {
  return bezeichnung.trim().toLowerCase().includes("grundsteuer");
}

async function ermittle(tx: Tx | typeof db, abrechnungId: string) {
  const a = await tx.abrechnung.findUnique({
    where: { id: abrechnungId },
    select: {
      art: true,
      status: true,
      jahr: true,
      wohnungId: true,
      zeitraumVon: true,
      zeitraumBis: true,
      vorauszahlungenCent: true,
      ergebnisCent: true,
      co2KostenCent: true,
      co2AnteilVermieterProzent: true,
      co2AnteilVermieterCent: true,
    },
  });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  if (a.art !== "NEBENKOSTEN") return { a, vorschlag: null };
  const g = await tx.grundsteuer.findUnique({ where: { wohnungId_jahr: { wohnungId: a.wohnungId, jahr: a.jahr } } });
  if (!g) return { a, vorschlag: null };
  const anteil = grundsteuerAnteil(g.betragCent, g.jahr, { von: a.zeitraumVon, bis: a.zeitraumBis });
  if (!anteil) return { a, vorschlag: null };
  // Paket „nebenkosten“: Kommt die Grundsteuer schon aus einer anderen Quelle (Buchung, Hauskosten, Hausgeldabrechnung),
  // wird sie nicht noch einmal angeboten (sonst stünde sie doppelt in der Summe).
  const andereQuelle = await tx.abrechnungsposten.count({
    where: { abrechnungId, kostenart: 1, OR: [{ buchungId: { not: null } }, { hauskostenpostenId: { not: null } }, { grundlagePostenId: { not: null } }] },
  });
  if (andereQuelle > 0) return { a, vorschlag: null };
  const herkunft = await tx.abrechnungsposten.findFirst({
    where: { abrechnungId, grundsteuerId: g.id },
    select: { id: true, betragCent: true, bezeichnung: true },
    orderBy: { reihenfolge: "asc" },
  });
  // Ohne Posten aus dieser Grundsteuer: einen von Hand angelegten „Grundsteuer“-Posten ohne Herkunft suchen.
  const vonHand = herkunft
    ? null
    : ((
        await tx.abrechnungsposten.findMany({
          where: { abrechnungId, grundsteuerId: null, buchungId: null, hauskostenpostenId: null, grundlagePostenId: null },
          select: { id: true, betragCent: true, bezeichnung: true },
          orderBy: { reihenfolge: "asc" },
        })
      ).find((p) => meintGrundsteuer(p.bezeichnung)) ?? null);
  const posten = herkunft ?? vonHand;
  const aktion = vonHand ? "verknuepfen" : !herkunft ? "uebernehmen" : herkunft.betragCent !== anteil.betragCent ? "aktualisieren" : null;
  const vorschlag: GrundsteuerVorschlag = { grundsteuerId: g.id, jahr: g.jahr, jahresbetragCent: g.betragCent, anteil, posten, aktion };
  return { a, vorschlag };
}

/** Vorschlag für die Abrechnungsseite; null bei HAUSGELD, ohne Grundsteuer im Jahr oder ohne Tag des Zeitraums im Jahr. */
export async function grundsteuerVorschlag(akteur: Akteur, abrechnungId: string): Promise<GrundsteuerVorschlag | null> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId }, "lesen", UNBEKANNT);
  return (await ermittle(db, abrechnungId)).vorschlag;
}

/**
 * Übernimmt die Grundsteuer als umlagefähigen Posten „Grundsteuer“ (anteilig nach Tagen), verknüpft einen von Hand
 * angelegten Posten „Grundsteuer“ mit ihr (Herkunft und Betrag; Bezeichnung und „umlagefähig“ bleiben) oder
 * aktualisiert den vorhandenen Posten aus dieser Grundsteuer. Danach Summen aus allen Posten und Ergebnis neu (wie beim Übernehmen
 * eines KI-Vorschlags). Nur NEBENKOSTEN; nie ein zweiter Posten aus derselben Grundsteuer.
 */
export async function uebernimmGrundsteuer(akteur: Akteur, abrechnungId: string, baseVersion: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const { a, vorschlag } = await ermittle(tx, abrechnungId);
    if (a.art !== "NEBENKOSTEN") throw new RegelFehler("Die Grundsteuer lässt sich nur in eine Nebenkostenabrechnung übernehmen.");
    verlangeNichtFest(a);
    if (!vorschlag) throw new RegelFehler(`Für diese Einheit ist für ${a.jahr} keine Grundsteuer erfasst, die in den Abrechnungszeitraum fällt.`);
    if (!vorschlag.aktion) throw new RegelFehler("Der Posten „Grundsteuer“ ist schon aktuell.");

    // Erst die Version der Abrechnung prüfen und erhöhen, dann die Posten ändern.
    const { count } = await tx.abrechnung.updateMany({ where: { id: abrechnungId, version }, data: { version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id: abrechnungId } }), UNBEKANNT);

    const { anteil } = vorschlag;
    if (vorschlag.aktion === "verknuepfen" && vorschlag.posten) {
      await tx.abrechnungsposten.update({
        where: { id: vorschlag.posten.id },
        data: { betragCent: anteil.betragCent, schluessel: anteil.schluessel, grundsteuerId: vorschlag.grundsteuerId, version: { increment: 1 } },
      });
    } else if (vorschlag.posten) {
      await tx.abrechnungsposten.update({
        where: { id: vorschlag.posten.id },
        data: { betragCent: anteil.betragCent, schluessel: anteil.schluessel, umlagefaehig: true, version: { increment: 1 } },
      });
    } else {
      const letzte = await tx.abrechnungsposten.aggregate({ where: { abrechnungId }, _max: { reihenfolge: true } });
      await tx.abrechnungsposten.create({
        data: {
          abrechnungId,
          bezeichnung: GRUNDSTEUER_BEZEICHNUNG,
          betragCent: anteil.betragCent,
          umlagefaehig: true,
          schluessel: anteil.schluessel,
          reihenfolge: (letzte._max.reihenfolge ?? -1) + 1,
          grundsteuerId: vorschlag.grundsteuerId,
          // Paket „nebenkosten“: Kostenart nach § 2 Nr. 1 BetrKV
          kostenart: 1,
        },
      });
    }

    const posten = await tx.abrechnungsposten.findMany({ where: { abrechnungId }, select: { betragCent: true, umlagefaehig: true } });
    const summen = summenAusPosten(posten);
    const ergebnis = ergebnisVorschlag("NEBENKOSTEN", {
      ...summen,
      vorauszahlungenCent: a.vorauszahlungenCent,
      co2AnteilVermieterCent: co2AnteilWirksam({ ...a, co2AnteilVermieterProzent: a.co2AnteilVermieterProzent?.toString() ?? null }),
    });
    await tx.abrechnung.update({ where: { id: abrechnungId }, data: { ...summen, ergebnisCent: ergebnis ?? a.ergebnisCent } });

    const auditAktion = { uebernehmen: "grundsteuer_uebernehmen", verknuepfen: "grundsteuer_verknuepfen", aktualisieren: "grundsteuer_aktualisieren" }[vorschlag.aktion];
    await auditEintrag(tx, akteur, auditAktion, "Abrechnung", abrechnungId, {
      grundsteuerId: vorschlag.grundsteuerId,
      jahr: vorschlag.jahr,
      betragCent: anteil.betragCent,
      ...(vorschlag.posten ? { vorherCent: vorschlag.posten.betragCent } : {}),
      schluessel: anteil.schluessel,
    });
    return tx.abrechnung.findUniqueOrThrow({ where: { id: abrechnungId } });
  });
}
