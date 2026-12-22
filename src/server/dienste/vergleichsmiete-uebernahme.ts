// Vergleichsmiete aus einem Mietspiegel-Vorschlag prüfen und übernehmen (Paket „kauf2“). Ziel ist die Einheit des
// Vorschlags, sonst das Wohnobjekt (Vorgabe für seine Einheiten). Übernehmen nur ein Mensch über die Web-Sitzung ab
// EDITOR mit Schreibrecht am Ziel; je Angabe ankreuzbar (Spanne mit Mittelwert, Quelle, Stand, Dokument).

import { z } from "zod";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { euro } from "@/lib/kaufrechner/rechnen";
import { spanneAus, type Spanne } from "@/lib/mietrecht/vergleichsmiete";
import { leseVergleichsmieteVorschlag } from "@/lib/mietrecht/vorschlag";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { holeAuslesevorschlag } from "./auslesevorschlaege";
import { MELDUNG_UEBERNAHME_MENSCH } from "./expose-uebernahme";
import { pruefe, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diesen Vorschlag gibt es nicht.";

const spanneText = (s: Spanne | null) =>
  s ? `${euro(s.vonCent)} – ${euro(s.bisCent)} je m²${s.mittelCent !== null ? ` (Mittel ${euro(s.mittelCent)})` : ""}` : null;

async function ziel(wohnobjektId: string, wohnungId: string | null) {
  const felder = { version: true, vergleichsmieteVonCent: true, vergleichsmieteBisCent: true, vergleichsmieteMittelCent: true, vergleichsmieteQuelle: true, vergleichsmieteStand: true, vergleichsmieteDokumentId: true } as const;
  const z = wohnungId
    ? await db.wohnung.findUnique({ where: { id: wohnungId }, select: { ...felder, bezeichnung: true } })
    : await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { ...felder, name: true } });
  if (!z) throw new NichtGefundenFehler(UNBEKANNT);
  return { art: wohnungId ? ("einheit" as const) : ("objekt" as const), ...z };
}

/** Prüf-Dialog: Vorschlag (Spanne, Quelle, Zitat) neben den heutigen Werten des Ziels. */
export async function holeVergleichsmietePruefung(akteur: Akteur, vorschlagId: string) {
  const v = await holeAuslesevorschlag(akteur, vorschlagId);
  if (v.art !== "VERGLEICHSMIETE") throw new NichtGefundenFehler(UNBEKANNT);
  const daten = v.status === "OFFEN" || v.status === "UEBERNOMMEN" ? leseVergleichsmieteVorschlag(v.daten) : null;
  const z = await ziel(v.wohnobjektId, v.wohnungId);
  const zeilen = daten
    ? [
        { schluessel: "spanne", bezeichnung: "Vergleichsmiete", vorschlag: spanneText(daten)!, heute: spanneText(spanneAus(z)), fundstelle: daten.zitat },
        ...(daten.quelle ? [{ schluessel: "quelle", bezeichnung: "Quelle", vorschlag: daten.quelle, heute: z.vergleichsmieteQuelle, fundstelle: null }] : []),
        ...(daten.stand ? [{ schluessel: "stand", bezeichnung: "Stand", vorschlag: formatiereDatum(leseDatum(daten.stand)), heute: z.vergleichsmieteStand ? formatiereDatum(z.vergleichsmieteStand) : null, fundstelle: null }] : []),
        ...(v.dokument ? [{ schluessel: "dokument", bezeichnung: "Mietspiegel verknüpfen", vorschlag: v.dokument.titel, heute: null, fundstelle: null }] : []),
      ].map((zeile) => ({ ...zeile, vorgabe: zeile.heute === null, gleich: zeile.heute === zeile.vorschlag }))
    : [];
  return {
    vorschlag: { ...v, daten: undefined },
    hinweis: daten?.hinweis ?? null,
    ziel: { art: z.art, name: "bezeichnung" in z ? z.bezeichnung : z.name, version: z.version },
    zeilen,
  };
}

const VERSION_FEHLT = "Die Version fehlt. Bitte die Seite neu laden.";
const uebernahmeSchema = z.object({
  felder: z
    .union([z.array(z.string().max(20)).max(10), z.string().max(20)])
    .optional()
    .transform((w) => (w === undefined ? [] : Array.isArray(w) ? w : [w])),
  zielVersion: z
    .union([z.number(), z.string()], { error: VERSION_FEHLT })
    .transform((w) => Number(w))
    .pipe(z.number({ error: VERSION_FEHLT }).int(VERSION_FEHLT).min(1, VERSION_FEHLT)),
});

export async function uebernimmVergleichsmieteVorschlag(akteur: Akteur, vorschlagId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_UEBERNAHME_MENSCH);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  const v = await db.auslesevorschlag.findUnique({ where: { id: vorschlagId } });
  if (!v || v.art !== "VERGLEICHSMIETE") throw new NichtGefundenFehler(UNBEKANNT);
  if (v.wohnungId) await verlangeOrt(akteur, { wohnungId: v.wohnungId }, "aendern", UNBEKANNT);
  else await verlangeWohnobjekt(akteur, v.wohnobjektId, "aendern", UNBEKANNT);
  const daten = v.status === "OFFEN" ? leseVergleichsmieteVorschlag(v.daten) : null;
  if (!daten) throw new RegelFehler("Dieser Vorschlag ist schon erledigt oder noch nicht fertig.");
  const an = (k: string) => d.felder.includes(k);
  const neu = {
    ...(an("spanne") ? { vergleichsmieteVonCent: daten.vonCent, vergleichsmieteBisCent: daten.bisCent, vergleichsmieteMittelCent: daten.mittelCent } : {}),
    ...(an("quelle") && daten.quelle ? { vergleichsmieteQuelle: daten.quelle } : {}),
    ...(an("stand") && daten.stand ? { vergleichsmieteStand: leseDatum(daten.stand) } : {}),
    ...(an("dokument") && v.dokumentId ? { vergleichsmieteDokumentId: v.dokumentId } : {}),
  };
  return db.$transaction(async (tx) => {
    const r = await tx.auslesevorschlag.updateMany({
      where: { id: vorschlagId, version, status: "OFFEN" },
      data: { status: "UEBERNOMMEN", erledigtAm: new Date(), erledigtVonId: akteur.nutzer.id, version: { increment: 1 } },
    });
    if (r.count === 0) throw new KonfliktFehler();
    if (Object.keys(neu).length > 0) {
      const daten = { ...neu, version: { increment: 1 } };
      const { count } = v.wohnungId
        ? await tx.wohnung.updateMany({ where: { id: v.wohnungId, version: d.zielVersion }, data: daten })
        : await tx.wohnobjekt.updateMany({ where: { id: v.wohnobjektId, version: d.zielVersion }, data: daten });
      if (count === 0) throw new KonfliktFehler();
      await auditEintrag(tx, akteur, "aendern", v.wohnungId ? "Wohnung" : "Wohnobjekt", v.wohnungId ?? v.wohnobjektId, { felder: Object.keys(neu), herkunft: `vorschlag:${vorschlagId}` });
    }
    await auditEintrag(tx, akteur, "uebernehmen", "Auslesevorschlag", vorschlagId, { wohnobjektId: v.wohnobjektId, felder: d.felder.filter((f) => ["spanne", "quelle", "stand", "dokument"].includes(f)) });
    return { wohnobjektId: v.wohnobjektId, wohnungId: v.wohnungId };
  });
}
