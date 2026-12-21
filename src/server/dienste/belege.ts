// Belege nach Jahr („Jahresmappe“, Pakete „belege“ und „sichten“): Buchungen, Abrechnungen und Dokumente eines Jahres
// für einen Bereich (gesamt, Wohnobjekt, Einheit) in der Sicht „steuerlich“ (Zahlung) oder „angefallen“
// (Zugehörigkeit). Regeln in src/lib/belege/ (jahr.ts, mappe.ts), Laden in src/server/belege/.
//
// Rechte: Lesen ab VIEWER (auch per Lese-Key über REST/MCP – die Mappe enthält nur, was über Buchungen und Dokumente
// ohnehin lesbar ist). Der Export (ZIP, Sammel-PDF) ist ein Abruf vieler Dateien: nur über die Web-Sitzung, mit
// Grenzen und einem Eintrag im AuditLog. Mieter werden wie überall abgelehnt.

import { BESTAND_OBJEKT } from "@/server/access/bestand";
import { exportDateiname } from "@/lib/belege/dateinamen";
import { baueJahresmappe } from "@/lib/belege/mappe";
import type { Sicht } from "@/lib/belege/jahr";
import type { Jahresmappe, MappenBereich, MappenDokument, MappenWahl } from "@/lib/belege/typen";
import { baueEigentuemerMappe } from "@/lib/belege/eigentum";
import { AnfrageZuGrossFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  anWohnungBedingung,
  dokumentBedingung,
  eigentuemerBedingung,
  ladeSicht,
  objektOderWohnungBedingung,
  undBereich,
  verlangeOrt,
  verlangeWohnobjekt,
  wohnobjektBedingung,
  wohnungBedingung,
} from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { ladeBereich, ladeJahre, ladeMappenDaten, type BereichInfo } from "@/server/belege/laden";
import { db } from "@/server/db";
import { auswertungsAnteile } from "@/server/eigentum/wirksam";
import { dateiVorhanden } from "@/server/speicher";

export type ExportFormat = "zip" | "pdf";

/** Grenzen des Exports: höchstens so viele Dateien bzw. Bytes (Summe der Dateigrößen). */
export const EXPORT_GRENZEN: Record<ExportFormat, { dateien: number; bytes: number }> = {
  zip: { dateien: 2000, bytes: 2 * 1024 * 1024 * 1024 },
  pdf: { dateien: 300, bytes: 200 * 1024 * 1024 },
};

/**
 * Bereich der Mappe mit eingeschränkter Sicht (Paket „zugang“): gewähltes Objekt bzw. gewählte Einheit muss lesbar
 * sein (sonst 404), alle Abfragen nur im Bereich; „gesamt“ = alles im Bereich.
 */
async function bereichMitSicht(akteur: Akteur, bereich: MappenBereich): Promise<BereichInfo> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return ladeBereich(bereich);
  if (bereich.art === "wohnobjekt") await verlangeWohnobjekt(akteur, bereich.id, "lesen", "Wohnobjekt nicht gefunden.");
  if (bereich.art === "wohnung") await verlangeOrt(akteur, { wohnungId: bereich.id }, "lesen", "Einheit nicht gefunden.");
  return ladeBereich(bereich, {
    buchung: objektOderWohnungBedingung(s) ?? {},
    abrechnung: anWohnungBedingung(s) ?? {},
    dokument: dokumentBedingung(s) ?? {},
    wohnungIds: [...s.bereich.wohnungen.lesen],
  });
}

/** Jahre mit Einträgen im Bereich in der gewählten Sicht, neueste zuerst. */
export async function belegJahre(akteur: Akteur, bereich: MappenBereich, sicht: Sicht): Promise<number[]> {
  verlangeLesen(akteur);
  return ladeJahre(await bereichMitSicht(akteur, bereich), sicht);
}

/**
 * Mappe eines Jahres; mit `wahl.eigentuemer` (Paket „eigentuemer“) nur Orte mit seinem Anteil und Summen anteilig
 * (src/lib/belege/eigentum.ts). Ein unbekannter Eigentümer → 404.
 */
export async function ladeJahresmappe(akteur: Akteur, wahl: MappenWahl): Promise<Jahresmappe> {
  verlangeLesen(akteur);
  const sichtbar = eigentuemerBedingung(await ladeSicht(akteur));
  const eigentuemer = wahl.eigentuemer
    ? await db.eigentuemer.findFirst({ where: undBereich({ id: wahl.eigentuemer }, sichtbar), select: { id: true, name: true } })
    : null;
  if (wahl.eigentuemer && !eigentuemer) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
  const daten = await ladeMappenDaten(await bereichMitSicht(akteur, wahl.bereich), wahl.jahr);
  const art = { sicht: wahl.sicht, steuer: wahl.steuer, art: wahl.art };
  return eigentuemer ? baueEigentuemerMappe(daten, art, eigentuemer, await auswertungsAnteile(db)) : baueJahresmappe(daten, art);
}

/** Auswahl der Bereiche (Wohnobjekte mit Einheiten) für die Seite. */
export async function belegBereiche(akteur: Akteur) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  return db.wohnobjekt.findMany({
    // Paket „kaufrechner“: nur Bestand
    where: undBereich(BESTAND_OBJEKT, wohnobjektBedingung(s)),
    select: { id: true, name: true, wohnungen: { where: wohnungBedingung(s), select: { id: true, bezeichnung: true }, orderBy: { bezeichnung: "asc" } } },
    orderBy: { name: "asc" },
  });
}

/** Umfang eines Exports und ob er in die Grenzen passt (für die Seite, ohne AuditLog). */
export function exportUmfang(mappe: Jahresmappe, format: ExportFormat): { dateien: number; bytes: number; meldung: string | null } {
  const dateien = mappe.dateien.length;
  const bytes = mappe.dateien.reduce((s, d) => s + d.groesse, 0);
  const g = EXPORT_GRENZEN[format];
  const mb = (b: number) => `${Math.round(b / 1024 / 1024)} MB`;
  let meldung: string | null = null;
  if (dateien > g.dateien || bytes > g.bytes) {
    meldung =
      `Zu viel für ${format === "zip" ? "ein ZIP" : "ein Sammel-PDF"}: ${dateien} Dateien mit ${mb(bytes)} ` +
      `(höchstens ${g.dateien} Dateien und ${mb(g.bytes)}). Bitte enger wählen, z. B. einen Bereich, ` +
      `den Filter steuerrelevant oder eine Art${format === "pdf" ? " – oder das ZIP nehmen" : ""}.`;
  }
  return { dateien, bytes, meldung };
}

export interface BelegExport {
  mappe: Jahresmappe;
  /** Dateien mit Angabe, ob sie in der Ablage liegen */
  dateien: (MappenDokument & { vorhanden: boolean })[];
  dateiname: string;
}

/**
 * Bereitet einen Export vor (nur Web-Sitzung ab VIEWER): Mappe laden, Grenzen prüfen (413 mit Meldung statt stillem
 * Kürzen), Dateien in der Ablage prüfen und den Abruf ins AuditLog schreiben. Die Dateien liest danach der Export.
 */
export async function bereiteBelegExportVor(akteur: Akteur, wahl: MappenWahl, format: ExportFormat): Promise<BelegExport> {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Der Export der Belege ist nur über die Web-Oberfläche abrufbar.");
  const mappe = await ladeJahresmappe(akteur, wahl);
  const umfang = exportUmfang(mappe, format);
  if (umfang.meldung) throw new AnfrageZuGrossFehler(umfang.meldung);
  const dateien = await Promise.all(mappe.dateien.map(async (d) => ({ ...d, vorhanden: await dateiVorhanden(d.sha256) })));
  await auditEintrag(db, akteur, "exportieren", "Belegmappe", wahl.bereich.art === "gesamt" ? "gesamt" : wahl.bereich.id, {
    format,
    jahr: wahl.jahr,
    sicht: wahl.sicht,
    bereich: wahl.bereich.art,
    steuer: wahl.steuer,
    art: wahl.art,
    ...(mappe.eigentuemer ? { eigentuemerId: mappe.eigentuemer.id, eigentuemer: mappe.eigentuemer.name } : {}),
    dateien: dateien.length,
    dokumentIds: dateien.map((d) => d.id),
  });
  return { mappe, dateien, dateiname: exportDateiname(wahl.jahr, wahl.sicht, wahl.bereich, mappe.bereichTitel, format, mappe.eigentuemer?.name) };
}
