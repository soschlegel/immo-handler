// Exposé-Vorschlag prüfen und übernehmen (Paket „kauf2“). Zeilen und Plan aus `src/lib/kaufrechner/expose-uebernahme.ts`;
// hier Laden des heutigen Stands, Rechte und Schreiben in einer Transaktion mit AuditLog.
//
// Rechte: Lesen wie der Vorschlag. Übernehmen nur ein Mensch über die Web-Sitzung ab EDITOR mit Schreibrecht an Objekt
// und Einträgen am Objekt (eingeschränkt: eigenes Objekt oder Freigabe „bearbeiten“); nie per Key.
//
// Konflikte: Der Dialog schickt die Versionen mit, die er gezeigt hat (Vorschlag, Objekt, Einheit, Hauptszenario).
// Hat sich eines davon inzwischen geändert, bricht alles mit 409 ab (nichts halb übernommen).
// Finanzierung: Hatte das Hauptszenario noch keinen Kaufpreis (neuer Kandidat), werden Eigenkapital (= Kaufnebenkosten)
// und Darlehen 1 wie beim Anlegen eines Kandidaten gesetzt; sonst bleibt die Finanzierung (der Rechner zeigt eine Lücke).

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { fuegeEingabenZusammen, leseEingaben, passeDarlehen1An, type TeilEingaben } from "@/lib/kaufrechner";
import { leseExposeDaten } from "@/lib/kaufrechner/expose-daten";
import { planeUebernahme, pruefZeilen, type StandUebernahme } from "@/lib/kaufrechner/expose-uebernahme";
import { rechneKosten } from "@/lib/kaufrechner/kosten";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { neueZuordnungen } from "@/server/kontakte/zuordnung";
import { ladeRahmenDaten } from "@/server/kaufrechner/rahmen";
import { holeAuslesevorschlag } from "./auslesevorschlaege";
import { pruefe, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diesen Vorschlag gibt es nicht.";
export const MELDUNG_UEBERNAHME_MENSCH = "Einen Vorschlag übernimmt nur ein Mensch in der Web-Oberfläche.";

/** Heutiger Stand für Zeilen und Plan, dazu die Versionen für die Konfliktprüfung. */
async function ladeStand(c: Tx | typeof db, wohnobjektId: string) {
  const o = await c.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: {
      version: true,
      name: true,
      strasse: true,
      plz: true,
      ort: true,
      bundesland: true,
      baujahr: true,
      angebotspreisCent: true,
      notiz: true,
      status: true,
      energieausweis: { select: { id: true } },
      kontakte: { select: { kontakt: { select: { name: true, firma: true, email: true } } } },
      szenarien: { where: { hauptszenario: true }, select: { id: true, version: true, eingaben: true } },
      wohnungen: {
        orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
        take: 1,
        select: { id: true, version: true, art: true, wohnflaecheQm: true, grundstuecksflaecheQm: true, zimmer: true, lage: true, energieausweis: { select: { id: true } } },
      },
    },
  });
  if (!o) throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
  const w = o.wohnungen[0] ?? null;
  const sz = o.szenarien[0] ?? null;
  const e = sz ? leseEingaben(sz.eingaben) : null;
  const stand: StandUebernahme = {
    objekt: { name: o.name, strasse: o.strasse, plz: o.plz, ort: o.ort, bundesland: o.bundesland, baujahr: o.baujahr, angebotspreisCent: o.angebotspreisCent, notiz: o.notiz },
    einheit: w
      ? { art: w.art, wohnflaecheQm: w.wohnflaecheQm?.toNumber() ?? null, grundstuecksflaecheQm: w.grundstuecksflaecheQm?.toNumber() ?? null, zimmer: w.zimmer?.toNumber() ?? null, lage: w.lage }
      : null,
    energieausweisVorhanden: !!o.energieausweis || !!w?.energieausweis,
    szenario: e
      ? {
          kaufpreisCent: e.kauf.kaufpreisCent,
          maklerBp: e.kauf.maklerBp,
          kaltmieteMonatCent: e.vermietung.kaltmieteMonatCent,
          nichtUmlagefaehigMonatCent: e.vermietung.nichtUmlagefaehigMonatCent,
          kostenMonatCent: e.eigennutzung.kostenMonatCent,
          vermietetBeiKauf: e.miete.vermietetBeiKauf,
        }
      : null,
    kontakte: o.kontakte.flatMap(({ kontakt: k }) => [k.name, k.firma, k.email]).filter((x): x is string => !!x).map((x) => x.toLowerCase()),
  };
  const versionen = { objekt: o.version, einheitId: w?.id ?? null, einheit: w?.version ?? null, szenarioId: sz?.id ?? null, szenario: sz?.version ?? null };
  return { stand, versionen, status: o.status, einheitArt: w?.art ?? null };
}

/** Prüf-Dialog: Vorschlag, Zeilen (Vorschlag mit Fundstelle neben dem heutigen Wert) und Versionen. */
export async function holeExposePruefung(akteur: Akteur, vorschlagId: string) {
  const vorschlag = await holeAuslesevorschlag(akteur, vorschlagId);
  if (vorschlag.art !== "EXPOSE") throw new NichtGefundenFehler(UNBEKANNT);
  const { stand, versionen } = await ladeStand(db, vorschlag.wohnobjektId);
  const daten = leseExposeDaten(vorschlag.status === "OFFEN" || vorschlag.status === "UEBERNOMMEN" ? vorschlag.daten : null);
  return { vorschlag: { ...vorschlag, daten: undefined }, zeilen: pruefZeilen(daten, stand, formatiereDatum(heute())), versionen };
}

const zahl = z.union([z.number(), z.string()]).nullish().transform((w) => (w === null || w === undefined || w === "" ? null : Number(w)));
const uebernahmeSchema = z.object({
  felder: z
    .union([z.array(z.string().max(40)).max(50), z.string().max(40)])
    .optional()
    .transform((w) => (w === undefined ? [] : Array.isArray(w) ? w : [w])),
  objektVersion: zahl,
  einheitVersion: zahl,
  szenarioVersion: zahl,
});

async function pruefeGleich(count: number) {
  if (count === 0) throw new KonfliktFehler();
}

/** Übernimmt die angekreuzten Angaben in einem Zug (Objekt, erste Einheit, Energieausweis, Kontakt, Hauptszenario). */
export async function uebernimmExposeVorschlag(akteur: Akteur, vorschlagId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_UEBERNAHME_MENSCH);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  const v = await db.auslesevorschlag.findUnique({ where: { id: vorschlagId } });
  if (!v || v.art !== "EXPOSE") throw new NichtGefundenFehler(UNBEKANNT);
  const wohnobjektId = v.wohnobjektId;
  await verlangeWohnobjekt(akteur, wohnobjektId, "aendern", UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  if (v.status !== "OFFEN") throw new RegelFehler("Dieser Vorschlag ist schon erledigt oder noch nicht fertig.");
  const heuteText = formatiereDatum(heute());

  return db.$transaction(async (tx) => {
    const { count } = await tx.auslesevorschlag.updateMany({
      where: { id: vorschlagId, version, status: "OFFEN" },
      data: { status: "UEBERNOMMEN", erledigtAm: new Date(), erledigtVonId: akteur.nutzer.id, version: { increment: 1 } },
    });
    await pruefeGleich(count);
    const { stand, versionen, einheitArt } = await ladeStand(tx, wohnobjektId);
    const plan = planeUebernahme(leseExposeDaten(v.daten), stand, d.felder, heuteText);

    if (Object.keys(plan.objekt).length > 0) {
      if (d.objektVersion !== versionen.objekt) throw new KonfliktFehler();
      const r = await tx.wohnobjekt.updateMany({ where: { id: wohnobjektId, version: versionen.objekt }, data: { ...plan.objekt, version: { increment: 1 } } });
      await pruefeGleich(r.count);
      await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", wohnobjektId, { felder: Object.keys(plan.objekt), herkunft: `vorschlag:${vorschlagId}` });
    }
    if (Object.keys(plan.einheit).length > 0 && versionen.einheitId) {
      if (d.einheitVersion !== versionen.einheit) throw new KonfliktFehler();
      const r = await tx.wohnung.updateMany({ where: { id: versionen.einheitId, version: versionen.einheit! }, data: { ...plan.einheit, version: { increment: 1 } } });
      await pruefeGleich(r.count);
      await auditEintrag(tx, akteur, "aendern", "Wohnung", versionen.einheitId, { felder: Object.keys(plan.einheit), herkunft: `vorschlag:${vorschlagId}` });
    }
    if (plan.energieausweis) {
      const haus = (plan.einheit.art ?? einheitArt) === "HAUS" && versionen.einheitId;
      const ea = await tx.energieausweis.create({
        data: { ...(haus ? { wohnungId: versionen.einheitId! } : { wohnobjektId }), liegtVor: true, ...plan.energieausweis },
      });
      await auditEintrag(tx, akteur, "anlegen", "Energieausweis", ea.id, { ...(haus ? { wohnungId: versionen.einheitId! } : { wohnobjektId }), herkunft: `vorschlag:${vorschlagId}` });
    }
    if (plan.kontakt) {
      const k = plan.kontakt;
      const kontakt = await tx.kontakt.create({
        data: {
          ...neueZuordnungen([wohnobjektId]),
          rolle: "SONSTIGE",
          bezeichnung: "Anbieter laut Exposé",
          name: k.name ?? (k.firma ? "" : "Anbieter"),
          firma: k.firma,
          telefon: k.telefon,
          email: k.email,
          ...markiereEmailHerkunft(akteur, undefined, k.email),
        },
      });
      await auditEintrag(tx, akteur, "anlegen", "Kontakt", kontakt.id, { wohnobjektId, rolle: "SONSTIGE", herkunft: `vorschlag:${vorschlagId}` });
    }
    if (plan.szenario) await schreibeSzenario(tx, akteur, wohnobjektId, versionen, d.szenarioVersion, plan.szenario, vorschlagId);
    await auditEintrag(tx, akteur, "uebernehmen", "Auslesevorschlag", vorschlagId, { wohnobjektId, felder: plan.felder });
    return { wohnobjektId, felder: plan.felder };
  });
}

async function schreibeSzenario(
  tx: Tx,
  akteur: Akteur,
  wohnobjektId: string,
  versionen: { szenarioId: string | null; szenario: number | null },
  gezeigt: number | null,
  teil: NonNullable<TeilEingaben>,
  vorschlagId: string,
) {
  const rahmen = (await ladeRahmenDaten(tx, wohnobjektId)).rahmen;
  const alt = versionen.szenarioId ? leseEingaben((await tx.szenario.findUniqueOrThrow({ where: { id: versionen.szenarioId } })).eingaben) : leseEingaben({});
  let eingaben = fuegeEingabenZusammen(alt, teil);
  if (alt.kauf.kaufpreisCent === 0 && teil.kauf?.kaufpreisCent) {
    eingaben = { ...eingaben, finanzierung: { ...eingaben.finanzierung, eigenkapitalCent: rechneKosten(eingaben, rahmen).nebenkosten.summeCent } };
    eingaben = passeDarlehen1An(eingaben, rahmen);
  }
  if (versionen.szenarioId) {
    if (gezeigt !== versionen.szenario) throw new KonfliktFehler();
    const r = await tx.szenario.updateMany({ where: { id: versionen.szenarioId, version: versionen.szenario! }, data: { eingaben, version: { increment: 1 } } });
    await pruefeGleich(r.count);
    await auditEintrag(tx, akteur, "aendern", "Szenario", versionen.szenarioId, { felder: ["eingaben"], herkunft: `vorschlag:${vorschlagId}` });
    return;
  }
  const s = await tx.szenario.create({ data: { wohnobjektId, name: "Angebot", nutzung: "VERMIETUNG", hauptszenario: true, eingaben } });
  await auditEintrag(tx, akteur, "anlegen", "Szenario", s.id, { wohnobjektId, herkunft: `vorschlag:${vorschlagId}` });
}
