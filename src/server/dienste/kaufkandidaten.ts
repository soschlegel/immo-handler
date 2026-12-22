// Kaufkandidaten (Paket „kaufrechner“): Wohnobjekte mit einem Status außer BESTAND. Anlegen in einem Zug (Objekt,
// erste Einheit, Hauptszenario „Angebot“), Liste mit Kennzahlen des Hauptszenarios, Statuswechsel mit einem Klick.
// Rechte wie bei Wohnobjekten (eingeschränkte Bearbeiter legen Kandidaten für ihren Eigentümer an). „In den Bestand
// übernehmen“ liegt in `kaufkandidaten-uebernahme.ts`.

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { leseEingaben, leseProzentBp, neuesDarlehen, passeDarlehen1An, rechneSzenario, SZENARIO_NUTZUNGEN } from "@/lib/kaufrechner";
import { rechneKosten } from "@/lib/kaufrechner/kosten";
import { KANDIDATEN_STATUS, statusDesFilters, statusWechselErlaubt, WAEHLBARE_STATUS, type StatusFilter } from "@/lib/objekt-status";
import { EINHEIT_ARTEN } from "@/lib/nutzung";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { eigentuemerFuerNeuesObjekt, ladeSicht, szenarioBedingung, undBereich, verlangeWohnobjekt, wohnobjektBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { eigentuemerWahl, gibEigentum } from "@/server/eigentum/neues-objekt";
import { ladeRahmenDatenFuer } from "@/server/kaufrechner/rahmen";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { dezimalOpt, euroOpt, optText, wohnobjektSchema } from "./schemata";
import { hundertstelQm } from "@/lib/flaeche";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

const prozentOpt = (max: number) =>
  optText(10).transform((text, ctx) => {
    if (text === null) return null;
    const bp = leseProzentBp(text, max);
    if (bp === null) {
      ctx.addIssue({ code: "custom", message: "Bitte einen Prozentsatz wie 3,57 angeben." });
      return z.NEVER;
    }
    return bp;
  });

const kandidatSchema = wohnobjektSchema.extend({
  status: z.enum(KANDIDATEN_STATUS, { error: "Bitte einen Status wählen." }).optional(),
  art: z.enum(EINHEIT_ARTEN.filter((a) => a !== "STELLPLATZ") as ["WOHNUNG", "HAUS"], { error: "Bitte Wohnung oder Haus wählen." }).optional(),
  wohnflaecheQm: dezimalOpt(2, 100_000),
  zimmer: dezimalOpt(1, 100),
  kaufpreis: euroOpt(),
  makler: prozentOpt(2_000),
  /** nicht umlagefähige Kosten bzw. Hausgeld im Monat */
  hausgeld: euroOpt(),
  kaltmiete: euroOpt(),
  nutzung: z.enum(SZENARIO_NUTZUNGEN).optional(),
});

/**
 * Kandidat in einem Zug: Objekt (Status, Bundesland, Angebotspreis, Link), erste Einheit (Wohnung oder Haus) und das
 * Hauptszenario „Angebot“ aus den Angebotsdaten (Eigenkapital = Kaufnebenkosten, Rest als Darlehen 1 mit Vorgaben).
 */
export async function legeKandidatAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(kandidatSchema, eingabe);
  const eigentuemerId = await eigentuemerFuerNeuesObjekt(akteur, eigentuemerWahl(eingabe));
  const art = d.art ?? "WOHNUNG";
  const nutzung = d.nutzung ?? "VERMIETUNG";
  const kaufpreisCent = d.kaufpreis ?? 0;
  const hausgeld = d.hausgeld ?? 0;
  const flaeche = hundertstelQm(d.wohnflaecheQm);
  const rahmen = { wohnflaecheHundertstelQm: flaeche, baujahr: d.baujahr, bundesland: d.bundesland ?? null };
  let eingaben = leseEingaben({
    kauf: { kaufpreisCent, maklerBp: d.makler ?? 0 },
    vermietung: { kaltmieteMonatCent: d.kaltmiete ?? 0, nichtUmlagefaehigMonatCent: hausgeld },
    eigennutzung: { kostenMonatCent: hausgeld, ersparteMieteMonatCent: d.kaltmiete ?? 0 },
    finanzierung: { darlehen: [neuesDarlehen({ name: "Darlehen 1" })] },
  });
  eingaben = { ...eingaben, finanzierung: { ...eingaben.finanzierung, eigenkapitalCent: rechneKosten(eingaben, rahmen).nebenkosten.summeCent } };
  eingaben = passeDarlehen1An(eingaben, rahmen);
  return db.$transaction(async (tx) => {
    const objekt = await tx.wohnobjekt.create({
      data: {
        name: d.name,
        strasse: d.strasse,
        plz: d.plz,
        ort: d.ort,
        baujahr: d.baujahr,
        weg: art === "HAUS" ? (d.weg ?? false) : (d.weg ?? true),
        notiz: d.notiz,
        status: d.status ?? "ZU_PRUEFEN",
        bundesland: d.bundesland ?? null,
        angebotspreisCent: d.kaufpreis,
        anzeigeUrl: d.anzeigeUrl ?? null,
      },
    });
    const einheit = await tx.wohnung.create({
      data: { wohnobjektId: objekt.id, art, bezeichnung: art === "HAUS" ? "Haus" : "Wohnung", wohnflaecheQm: d.wohnflaecheQm, zimmer: d.zimmer },
    });
    const szenario = await tx.szenario.create({ data: { wohnobjektId: objekt.id, name: "Angebot", nutzung, hauptszenario: true, eingaben } });
    await auditEintrag(tx, akteur, "anlegen", "Wohnobjekt", objekt.id, { name: objekt.name, status: objekt.status, kandidat: true });
    await auditEintrag(tx, akteur, "anlegen", "Wohnung", einheit.id, { bezeichnung: einheit.bezeichnung, wohnobjektId: objekt.id, art });
    await auditEintrag(tx, akteur, "anlegen", "Szenario", szenario.id, { wohnobjektId: objekt.id, nutzung });
    await gibEigentum(tx, akteur, eigentuemerId, objekt.id);
    return { wohnobjekt: objekt, wohnung: einheit, szenario };
  });
}

/** Kandidaten (Vorgabe), Verworfene oder beides mit Kennzahlen des Hauptszenarios (berechnet). */
export async function listeKaufkandidaten(akteur: Akteur, filter: Exclude<StatusFilter, "bestand"> = "kandidaten") {
  verlangeLesen(akteur);
  const status = filter === "alle" ? [...KANDIDATEN_STATUS, "VERWORFEN" as const] : [...(statusDesFilters(filter) ?? [])];
  const sicht = await ladeSicht(akteur);
  const liste = await db.wohnobjekt.findMany({
    where: undBereich({ status: { in: status } }, wohnobjektBedingung(sicht)),
    orderBy: [{ geaendertAm: "desc" }, { id: "asc" }],
    select: { id: true, version: true, name: true, strasse: true, plz: true, ort: true, status: true, angebotspreisCent: true, anzeigeUrl: true, notiz: true, geaendertAm: true },
  });
  const stichtag = heute();
  // Rahmen und Hauptszenarien für alle Objekte der Liste in je einer Abfrage
  const ids = liste.map((o) => o.id);
  const [rahmen, hauptszenarien] = await Promise.all([
    ladeRahmenDatenFuer(db, ids),
    db.szenario.findMany({
      where: { wohnobjektId: { in: ids }, hauptszenario: true },
      orderBy: { id: "asc" },
      select: { id: true, wohnobjektId: true, name: true, nutzung: true, eingaben: true },
    }),
  ]);
  const hauptJe = new Map<string, (typeof hauptszenarien)[number]>();
  for (const h of hauptszenarien) if (!hauptJe.has(h.wohnobjektId)) hauptJe.set(h.wohnobjektId, h);
  return liste.map((o) => {
    const r = rahmen.get(o.id)!;
    const haupt = hauptJe.get(o.id);
    const ergebnis = haupt ? rechneSzenario(leseEingaben(haupt.eingaben), haupt.nutzung, r.rahmen, stichtag) : null;
    return {
      ...o,
      wohnflaecheHundertstelQm: r.rahmen.wohnflaecheHundertstelQm,
      hauptszenario: haupt ? { id: haupt.id, name: haupt.name, nutzung: haupt.nutzung } : null,
      ergebnis,
    };
  });
}

const statusSchema = z.object({
  status: z.enum(WAEHLBARE_STATUS, { error: "Bitte einen Status wählen." }),
  notiz: optText(2000),
});

/**
 * Statuswechsel mit einem Klick (zwischen den Kandidaten-Status und „Verworfen“). Eine Notiz (z. B. Grund beim
 * Verwerfen) wird mit Datum an die Notiz des Objekts angehängt.
 */
export async function setzeKandidatStatus(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(statusSchema, eingabe);
  await verlangeWohnobjekt(akteur, id, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const alt = await tx.wohnobjekt.findUnique({ where: { id }, select: { status: true, notiz: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    if (!statusWechselErlaubt(alt.status, d.status)) {
      throw new RegelFehler("Ein Objekt im Bestand ist kein Kaufkandidat; sein Status lässt sich hier nicht ändern.");
    }
    const vermerk = d.notiz ? `${formatiereDatum(heute())}: ${d.notiz}` : null;
    const notiz = vermerk ? [alt.notiz, vermerk].filter(Boolean).join("\n\n").slice(0, 4000) : undefined;
    const { count } = await tx.wohnobjekt.updateMany({ where: { id, version }, data: { status: d.status, notiz, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", id, { felder: ["status", ...(notiz ? ["notiz"] : [])], von: alt.status, nach: d.status });
    return tx.wohnobjekt.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Vergleich: die genannten Szenarien (höchstens 12, nur sichtbare; Unbekanntes fällt weg), ohne Auswahl die
 * Hauptszenarien aller Kaufkandidaten. Je Eintrag Objekt, Szenario und berechnetes Ergebnis.
 */
export async function ladeVergleich(akteur: Akteur, szenarioIds: readonly string[] = []) {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const where = undBereich(
    szenarioIds.length > 0 ? { id: { in: szenarioIds.slice(0, 12) } } : { hauptszenario: true, wohnobjekt: { status: { in: [...KANDIDATEN_STATUS] } } },
    szenarioBedingung(sicht),
  );
  const liste = await db.szenario.findMany({
    where,
    orderBy: [{ wohnobjekt: { name: "asc" } }, { hauptszenario: "desc" }, { name: "asc" }, { id: "asc" }],
    take: 12,
    include: { wohnobjekt: { select: { id: true, name: true, ort: true, status: true } } },
  });
  const stichtag = heute();
  // Rahmen je Objekt nur einmal (mehrere Szenarien desselben Objekts teilen ihn)
  const rahmen = await ladeRahmenDatenFuer(db, liste.map((s) => s.wohnobjektId));
  return liste.map((s) => {
    const r = rahmen.get(s.wohnobjektId)!;
    const eingaben = leseEingaben(s.eingaben);
    return { szenario: { id: s.id, name: s.name, nutzung: s.nutzung, hauptszenario: s.hauptszenario }, objekt: s.wohnobjekt, eingaben, ergebnis: rechneSzenario(eingaben, s.nutzung, r.rahmen, stichtag) };
  });
}
