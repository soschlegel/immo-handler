// PDF „Für den Steuerberater“ (Paket „steuer2“): lädt Steuer-Report und Jahresmappe desselben Umfangs (Jahr, Eigentümer,
// Objekt), rechnet die Überleitung und setzt das PDF (`src/server/steuer/steuerberater-pdf.ts`). Drei Wege: Download,
// Download zusammen mit den Belegen als ZIP, Ablage als Dokument am gewählten Wohnobjekt.
//
// Rechte: nur ein Mensch über die Web-Sitzung, Download ab VIEWER (wie Report und Export der Mappe), Ablage ab EDITOR mit
// Änderungsrecht am Objekt. Eingeschränkte Personen bekommen nur ihren Bereich (die geladenen Auswertungen filtern).
// Abgelegt wird nur je Objekt: Ein Dokument braucht genau einen Ort, und ein PDF über alle Objekte läge sonst dort, wo es
// Personen mit Zugriff auf nur ein Objekt lesen könnten. Jeder Abruf steht im AuditLog.

import { sichererTeil } from "@/lib/belege/dateinamen";
import { datumZuEingabe, heute } from "@/lib/datum";
import type { SteuerReport } from "@/lib/steuer-report";
import { steuerReportFuerObjekt } from "@/lib/steuer/report-objekt";
import { ueberleitung, type UeberleitungZeile } from "@/lib/steuer/ueberleitung";
import { BESTAND_OBJEKT } from "@/server/access/bestand";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, undBereich, verlangeOrt, wohnobjektBedingung, wohnungBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { zipPfade } from "@/server/belege/zip";
import { db } from "@/server/db";
import { betreiberAngaben, eigentumDerEinheiten, vermieterAus } from "@/server/eigentum/wirksam";
import { plaetze } from "@/server/last/plaetze";
import { legeDateiAb, sha256 } from "@/server/speicher";
import { steuerberaterPdf, type SteuerberaterDaten } from "@/server/steuer/steuerberater-pdf";
import { bereiteBelegExportVor, ladeJahresmappe, type BelegExport } from "./belege";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { ladeSteuerReport } from "./steuer-report";

export const MELDUNG_NUR_WEB_STEUERBERATER = "Das PDF für den Steuerberater erzeugt ein Mensch in der Web-Oberfläche.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

export interface SteuerberaterWahl {
  jahr: number;
  eigentuemerId?: string | null;
  /** null = alle Objekte */
  wohnobjektId?: string | null;
}

const mappenWahl = (w: SteuerberaterWahl) => ({
  jahr: w.jahr,
  sicht: "steuerlich" as const,
  bereich: w.wohnobjektId ? { art: "wohnobjekt" as const, id: w.wohnobjektId } : { art: "gesamt" as const },
  steuer: "alle" as const,
  art: null,
  eigentuemer: w.eigentuemerId || null,
});

function verlangeWeb(akteur: Akteur) {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_STEUERBERATER);
}

/** Überleitung Jahresmappe → Report für PDF und Seite (eine Rechnung); `report` gehört zum selben Umfang. */
export async function ladeUeberleitung(akteur: Akteur, wahl: SteuerberaterWahl, report: SteuerReport): Promise<UeberleitungZeile[]> {
  verlangeLesen(akteur);
  return ueberleitung((await ladeJahresmappe(akteur, mappenWahl(wahl))).summen, report);
}

/** Alles, was das PDF zeigt (auch für Tests und Beispieldaten). Unbekanntes Objekt, Kaufkandidat oder Eigentümer → 404. */
export async function ladeSteuerberaterDaten(akteur: Akteur, wahl: SteuerberaterWahl): Promise<SteuerberaterDaten> {
  verlangeWeb(akteur);
  const sicht = await ladeSicht(akteur);
  let report: SteuerReport = await ladeSteuerReport(akteur, wahl.jahr, wahl.eigentuemerId || undefined);
  let bereichTitel = "Alle Objekte";
  if (wahl.wohnobjektId) {
    const o = await db.wohnobjekt.findFirst({
      where: undBereich({ id: wahl.wohnobjektId, ...BESTAND_OBJEKT }, wohnobjektBedingung(sicht)),
      select: { id: true, name: true, wohnungen: { select: { id: true } } },
    });
    if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
    bereichTitel = o.name;
    report = steuerReportFuerObjekt(report, o.id, new Set(o.wohnungen.map((w) => w.id)));
  }
  const zeilen = await ladeUeberleitung(akteur, wahl, report);

  const wohnungIds = report.wohnungen.map((w) => w.id);
  const objektIds = report.objekte.map((o) => o.id);
  const objekte = await db.wohnobjekt.findMany({
    where: undBereich({ OR: [{ id: { in: objektIds } }, { wohnungen: { some: { id: { in: wohnungIds } } } }] }, wohnobjektBedingung(sicht)),
    select: {
      name: true,
      strasse: true,
      plz: true,
      ort: true,
      wohnungen: { where: undBereich({}, wohnungBedingung(sicht)), select: { id: true, bezeichnung: true }, orderBy: { bezeichnung: "asc" } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return {
    report,
    ueberleitung: zeilen,
    bereichTitel,
    vermieter: await vermieterVon(wahl.eigentuemerId || null, objekte.flatMap((o) => o.wohnungen.map((w) => w.id))),
    objekte: objekte.map((o) => ({
      name: o.name,
      anschrift: `${o.strasse}, ${o.plz} ${o.ort}`,
      einheiten: o.wohnungen.filter((w) => wohnungIds.includes(w.id)).map((w) => w.bezeichnung),
    })),
  };
}

/** Gewählter Eigentümer bzw. die Vermieter der Einheiten (Regel `vermieterAus`), jeder einmal. */
async function vermieterVon(eigentuemerId: string | null, wohnungIds: string[]) {
  const angaben = (v: { name: string; anschrift: string }) => ({ name: v.name, anschrift: v.anschrift });
  if (eigentuemerId) return [angaben(await db.eigentuemer.findUniqueOrThrow({ where: { id: eigentuemerId }, select: { name: true, anschrift: true } }))];
  const [eigentum, betreiber] = await Promise.all([eigentumDerEinheiten(db, wohnungIds), betreiberAngaben(db)]);
  const m = new Map<string, { name: string; anschrift: string }>();
  for (const id of wohnungIds) for (const v of vermieterAus(eigentum.get(id)?.anteile ?? [], betreiber).vermieter) m.set(v.id, angaben(v));
  return [...m.values()];
}

function dateiname(d: SteuerberaterDaten, endung: "pdf" | "zip") {
  const teile = [d.bereichTitel === "Alle Objekte" ? null : sichererTeil(d.bereichTitel, 60), d.report.eigentuemer ? sichererTeil(d.report.eigentuemer.name, 40) : null];
  return `${["Steuerberater", d.report.jahr, ...teile].filter(Boolean).join("_")}.${endung}`;
}

const protokoll = (w: SteuerberaterWahl) => ({ jahr: w.jahr, eigentuemerId: w.eigentuemerId || null, wohnobjektId: w.wohnobjektId || null });

/** PDF zum Herunterladen; schreibt den Abruf ins AuditLog. Den Platz für Exporte belegt die Route. */
export async function erzeugeSteuerberaterPdf(akteur: Akteur, wahl: SteuerberaterWahl): Promise<{ pdf: Buffer; dateiname: string }> {
  const daten = await ladeSteuerberaterDaten(akteur, wahl);
  const pdf = await steuerberaterPdf(daten);
  await auditEintrag(db, akteur, "exportieren", "SteuerberaterPdf", wahl.wohnobjektId || "gesamt", { format: "pdf", ...protokoll(wahl) });
  return { pdf, dateiname: dateiname(daten, "pdf") };
}

/** PDF und Belege des Jahres für ein ZIP: Das Belegverzeichnis nennt die Pfade im ZIP. Grenzen und AuditLog wie beim Export der Mappe. */
export async function bereiteSteuerberaterZipVor(akteur: Akteur, wahl: SteuerberaterWahl): Promise<{ exp: BelegExport; pdf: Buffer; dateiname: string }> {
  const daten = await ladeSteuerberaterDaten(akteur, wahl);
  const exp = await bereiteBelegExportVor(akteur, mappenWahl(wahl), "zip");
  const pfade = zipPfade(exp);
  const pdf = await steuerberaterPdf(daten, { datei: (id) => pfade.get(id) ?? "" });
  await auditEintrag(db, akteur, "exportieren", "SteuerberaterPdf", wahl.wohnobjektId || "gesamt", { format: "zip", ...protokoll(wahl) });
  return { exp, pdf, dateiname: dateiname(daten, "zip") };
}

/** Legt das PDF als Dokument (Sonstiges, nicht für Mieter freigegeben) am Wohnobjekt ab. */
export async function legeSteuerberaterPdfAb(akteur: Akteur, wahl: SteuerberaterWahl & { wohnobjektId: string }): Promise<{ dokumentId: string }> {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_STEUERBERATER);
  await verlangeOrt(akteur, { wohnobjektId: wahl.wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  const { pdf, name, titel } = await plaetze.export.mit(async () => {
    const daten = await ladeSteuerberaterDaten(akteur, wahl);
    const wer = daten.report.eigentuemer ? ` (${daten.report.eigentuemer.name})` : "";
    return { pdf: await steuerberaterPdf(daten), name: dateiname(daten, "pdf"), titel: `Für den Steuerberater ${wahl.jahr} – ${daten.bereichTitel}${wer}`.slice(0, 200) };
  });
  const hash = sha256(pdf);
  const neu = pruefeNeuesDokument({ titel, kategorie: "SONSTIGES", datum: datumZuEingabe(heute()), wohnobjektId: wahl.wohnobjektId });
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(tx, akteur, neu, { hash, dateiname: name, mimeTyp: "application/pdf", groesse: pdf.length }, { herkunft: "SteuerberaterPdf" });
      await auditEintrag(tx, akteur, "erzeugen", "SteuerberaterPdf", dok.id, protokoll(wahl));
      return { dokumentId: dok.id };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}
