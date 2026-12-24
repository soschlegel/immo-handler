// Ortsübliche Vergleichsmiete (Paket „kauf2“): am Wohnobjekt als Vorgabe für seine Einheiten, abweichend an der
// Einheit; dazu am Wohnobjekt „Mietpreisbremse gilt hier“ und „abgesenkte Kappungsgrenze 15 %“. Setzen ab EDITOR (auch
// per Schreib-Key über REST/MCP als Felder von Wohnobjekt bzw. Einheit), Lesen ab VIEWER. Rechenregeln in
// `src/lib/mietrecht/vergleichsmiete.ts` (Überschlag, keine Rechtsberatung).

import { z } from "zod";
import { heute } from "@/lib/datum";
import {
  basisQmCent,
  einordnung,
  kappung,
  mieteJeQmCent,
  monatsbetrag,
  spanneAus,
  wirksameSpanne,
} from "@/lib/mietrecht/vergleichsmiete";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefeVergleichsmiete, vergleichsmieteZuPrisma } from "@/server/kaufrechner/vergleichsmiete-pruefung";
import { aktuellBedingung, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { jaNeinOpt, kappungsgrenzeFelder, vergleichsmieteFelder } from "./schemata";
import { hundertstelQm } from "@/lib/flaeche";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const EINHEIT_UNBEKANNT = "Diese Einheit gibt es nicht.";
const MELDUNG_NUR_OBJEKT = "Mietpreisbremse und Kappungsgrenze gelten für das Wohnobjekt, nicht für eine einzelne Einheit.";

const objektSchema = z.object({ ...vergleichsmieteFelder(), mietpreisbremse: jaNeinOpt(), kappungsgrenze15: jaNeinOpt(), ...kappungsgrenzeFelder() });
const einheitSchema = z.object(vergleichsmieteFelder());

export type VergleichsmieteOrt = { wohnobjektId: string } | { wohnungId: string };

/** Setzt Vergleichsmiete (und am Objekt die beiden Schalter); nicht übergebene Felder bleiben. */
export async function setzeVergleichsmiete(akteur: Akteur, ort: VergleichsmieteOrt, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const gesetzt = (d: object) => Object.keys(d).filter((k) => d[k as keyof typeof d] !== undefined);
  if ("wohnungId" in ort) {
    const roh = (typeof eingabe === "object" && eingabe !== null ? eingabe : {}) as Record<string, unknown>;
    if (["mietpreisbremse", "kappungsgrenze15", "kappungsgrenzeQuelle", "kappungsgrenzeBis"].some((k) => roh[k] !== undefined && roh[k] !== null && roh[k] !== "")) {
      throw new EingabeFehler({ mietpreisbremse: MELDUNG_NUR_OBJEKT });
    }
    const d = pruefe(einheitSchema, eingabe);
    const felder = gesetzt(d);
    const id = ort.wohnungId;
    await verlangeOrt(akteur, { wohnungId: id }, "aendern", EINHEIT_UNBEKANNT);
    return db.$transaction(async (tx) => {
      const alt = await tx.wohnung.findUnique({ where: { id } });
      if (!alt) throw new NichtGefundenFehler(EINHEIT_UNBEKANNT);
      await pruefeVergleichsmiete(tx, akteur, alt, d);
      const { count } = await tx.wohnung.updateMany({ where: { id, version }, data: { ...vergleichsmieteZuPrisma(d), version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.wohnung.findUnique({ where: { id } }), EINHEIT_UNBEKANNT);
      await auditEintrag(tx, akteur, "aendern", "Wohnung", id, { felder });
      return tx.wohnung.findUniqueOrThrow({ where: { id } });
    });
  }
  const d = pruefe(objektSchema, eingabe);
  const felder = gesetzt(d);
  const id = ort.wohnobjektId;
  await verlangeWohnobjekt(akteur, id, "aendern", OBJEKT_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const alt = await tx.wohnobjekt.findUnique({ where: { id } });
    if (!alt) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
    await pruefeVergleichsmiete(tx, akteur, alt, d);
    const { count } = await tx.wohnobjekt.updateMany({ where: { id, version }, data: { ...vergleichsmieteZuPrisma(d), version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id } }), OBJEKT_UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", id, { felder });
    return tx.wohnobjekt.findUniqueOrThrow({ where: { id } });
  });
}

const VERGLEICH_FELDER = {
  vergleichsmieteVonCent: true,
  vergleichsmieteBisCent: true,
  vergleichsmieteMittelCent: true,
  vergleichsmieteQuelle: true,
  vergleichsmieteStand: true,
  vergleichsmieteDokumentId: true,
  vergleichsmieteBegruendung: true,
} as const;

/**
 * Karte „Miete im Vergleich“ an der Einheit: wirksame Spanne (eigene, sonst die des Objekts) mit Quelle, aktuelle
 * Kaltmiete je m² und Einordnung; bei laufendem Mietverhältnis die Runden der Kappungsgrenze. Nur einfache Werte.
 */
export async function holeMieteImVergleich(akteur: Akteur, wohnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", EINHEIT_UNBEKANNT);
  const w = await db.wohnung.findUnique({
    where: { id: wohnungId },
    select: {
      id: true,
      version: true,
      art: true,
      wohnflaecheQm: true,
      ...VERGLEICH_FELDER,
      wohnobjekt: { select: { id: true, version: true, mietpreisbremse: true, kappungsgrenze15: true, ...VERGLEICH_FELDER } },
      mietverhaeltnisse: { where: aktuellBedingung(heute()), take: 1, select: { kaltmieteCent: true } },
    },
  });
  if (!w) throw new NichtGefundenFehler(EINHEIT_UNBEKANNT);
  const wirksam = wirksameSpanne(spanneAus(w), spanneAus(w.wohnobjekt));
  const quelleZeile = wirksam?.herkunft === "einheit" ? w : w.wohnobjekt;
  let dokument: { id: string; titel: string } | null = null;
  if (wirksam && quelleZeile.vergleichsmieteDokumentId) {
    dokument = await db.dokument.findFirst({
      where: undBereich({ id: quelleZeile.vergleichsmieteDokumentId }, dokumentBedingung(await ladeSicht(akteur))),
      select: { id: true, titel: true },
    });
  }
  const flaeche = hundertstelQm(w.wohnflaecheQm);
  const aktuell = w.mietverhaeltnisse[0]?.kaltmieteCent ?? null;
  const basis = wirksam ? basisQmCent(wirksam.spanne) : null;
  const qm = aktuell === null ? null : mieteJeQmCent(aktuell, flaeche);
  const vergleichMonat = basis && flaeche ? monatsbetrag(basis.qmCent, flaeche) : null;
  return {
    wohnungId: w.id,
    version: w.version,
    wohnobjektId: w.wohnobjekt.id,
    objektVersion: w.wohnobjekt.version,
    eigene: spanneAus(w),
    eigeneQuelle: w.vergleichsmieteQuelle,
    eigeneBegruendung: w.vergleichsmieteBegruendung,
    eigenerStand: w.vergleichsmieteStand?.toISOString().slice(0, 10) ?? null,
    spanne: wirksam?.spanne ?? null,
    herkunft: wirksam?.herkunft ?? null,
    quelle: wirksam ? quelleZeile.vergleichsmieteQuelle : null,
    stand: wirksam ? (quelleZeile.vergleichsmieteStand?.toISOString().slice(0, 10) ?? null) : null,
    begruendung: wirksam ? quelleZeile.vergleichsmieteBegruendung : null,
    dokument,
    basisQmCent: basis?.qmCent ?? null,
    basisArt: basis?.art ?? null,
    flaecheHundertstelQm: flaeche,
    aktuelleKaltmieteCent: aktuell,
    aktuellQmCent: qm,
    einordnung: wirksam && qm !== null ? einordnung(qm, wirksam.spanne) : null,
    vergleichMonatCent: vergleichMonat,
    mietpreisbremse: w.wohnobjekt.mietpreisbremse,
    kappungsgrenze15: w.wohnobjekt.kappungsgrenze15,
    kappung: aktuell !== null && vergleichMonat !== null ? kappung(aktuell, vergleichMonat, w.wohnobjekt.kappungsgrenze15) : null,
  };
}
