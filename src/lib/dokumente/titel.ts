// Lesbarer Titel für ein neues Dokument (Paket „dokumente2“) – ein Vorschlag aus Kategorie, Jahr bzw. Datum und Ort statt des
// Dateinamens. Reine Funktion; Formular und Server rechnen mit denselben Angaben, damit gespeichert wird, was da stand.
// Ein getippter oder gespeicherter Titel wird nie überschrieben (Projektregel „Ersatzwert ist keine Wahl“).
//
// | Kategorie (bzw. was Rolle, KI-Ergebnis oder Dateiname sagen) | Vorschlag                                   | fehlt etwas |
// |---|---|---|
// | Abrechnung                 | „Nebenkostenabrechnung 2024 – WE 12“                          | ohne Jahr: „Nebenkostenabrechnung vom 28.12.2024 – WE 12“ |
// | Mietvertrag                | „Mietvertrag – WE 12 (ab 01.10.2022)“ (Mietbeginn)            | ohne Beginn: „(vom <Datum>)“ |
// | Nachtrag, Aufhebungsvertrag, Kaufvertrag | „Kaufvertrag – WE 12 (vom 10.03.2020)“          | ohne Datum ohne Klammer |
// | Rechnung                   | „Rechnung Beispiel GmbH – 12.03.2026“                         | ohne Absender: „Rechnung – WE 12 – 12.03.2026“ |
// | Protokoll                  | „Protokoll vom 12.03.2026 – WE 12“                            | ohne Datum: „Protokoll – WE 12“ |
// | Mietspiegel                | „Mietspiegel 2025 – Lindenhof“                                | ohne Jahr ohne |
// | Korrespondenz              | Dateiname lesbar gemacht: „Hausordnung neu – WE 12“           | nichtssagend: „Schreiben vom 12.03.2026 – WE 12“ |
// | Foto, Sonstiges, übrige    | Dateiname lesbar gemacht: „Wartung Heizung 2024 – WE 12“      | nichtssagend: „Foto – WE 12 – 12.03.2026“ |
//
// Das Jahr einer Abrechnung kommt von der Abrechnung, dem KI-Ergebnis oder dem Dateinamen, nie aus dem Datum: Die Abrechnung
// 2024 trägt ein Datum aus 2025. Der Absender kommt aus dem KI-Ergebnis oder dem Dateinamen („Rechnung_Beispiel_GmbH.pdf“).
// Ist der Dateiname schon lesbar, bleibt er zweiter Vorschlag.

import { jahrAusTitel } from "@/lib/belege/jahr";
import type { OrtArt } from "@/lib/dokument-ort";
import { nenntAbrechnung } from "./abschnitt";
import { KATEGORIE_BEZEICHNUNG } from "./kategorien";
import { suchtext } from "./suchtext";

export const MAX_TITEL_LAENGE = 200;

/** Was der Vorschlag vom Ort braucht (einfache Werte, auch für Client-Komponenten). */
export interface TitelOrt {
  art: OrtArt;
  /** „WE 12“ bzw. Name des Wohnobjekts */
  name: string;
  /** Beginn des Mietverhältnisses, „JJJJ-MM-TT“ */
  mietbeginn?: string | null;
  abrechnung?: { art: string; jahr: number } | null;
}

export interface TitelAngaben {
  kategorie: string;
  /** „JJJJ-MM-TT“ */
  datum?: string | null;
  dateiname?: string | null;
  ort?: TitelOrt | null;
  abrechnungsRolle?: string | null;
  /** gespeichertes Ergebnis der KI-Auswertung (nur Bestand; es wird nie eine neue angestoßen) */
  ki?: { dokumentArt?: string | null; jahr?: number | null; absender?: string | null } | null;
}

export interface TitelVorschlag {
  titel: string;
  /** der lesbare Dateiname, wenn er etwas anderes sagt */
  zweiter: string | null;
}

const ENDUNG = /\.[A-Za-z0-9]{2,5}$/;
const NICHTSSAGEND = /^(img|dsc|dscn|dscf|pxl|scan|scanned|doc|dok|dokument|document|datei|file|foto|fotos|image|bild|photo|unbenannt|untitled|kopie|copy|whatsapp|whatsapp image|adobe|camscanner|neu|vom|von|am|at|um)$/;

/** Dateiname ohne Endung, sonst unverändert (E-Mail-Anhänge, Bildunterschriften der Exposé-Fotos). */
export function titelAusDateiname(name: string): string {
  return name.replace(/\.[^.]{1,5}$/, "").slice(0, MAX_TITEL_LAENGE) || name;
}

/** Dateiname ohne Endung und Zähler, Unterstriche als Leerzeichen; null, wenn nichts Sprechendes übrig bleibt („IMG_2041“). */
export function lesbarerDateiname(dateiname: string): string | null {
  let name = dateiname
    .trim()
    .replace(ENDUNG, "")
    .replace(/[\s_]*\(\d{1,2}\)$/, "")
    .replace(/[_+]+/g, " ");
  // „hausordnung-neu-2024“: Bindestriche trennen Wörter; „WE-12 Bad“ und „Muster-Beispiel Küche“ bleiben.
  if (!/\s/.test(name) && (name.match(/-/g) ?? []).length >= 2 && !/^\d{4}-\d{2}-\d{2}$/.test(name)) name = name.replace(/-+/g, " ");
  name = name.replace(/\s+/g, " ").trim();
  const worte = suchtext(name).split(" ").filter((w) => /^[a-z]{3,}$/.test(w.replace(/[^a-z]/g, "")) && !/\d{3,}/.test(w));
  return worte.some((w) => !NICHTSSAGEND.test(w)) ? name.slice(0, MAX_TITEL_LAENGE) : null;
}

/** Der Dateiname ist ohne Zutun lesbar: Leerzeichen, keine Unterstrich-Ketten. */
const istLesbar = (dateiname: string) => {
  const ohne = dateiname.replace(ENDUNG, "");
  return !/_/.test(ohne) && lesbarerDateiname(dateiname) !== null && (/\s/.test(ohne) || !/[\d-]/.test(ohne));
};

/**
 * Ein Titel sieht nach Dateiname aus: Unterstriche, Dateiendung, Kamera- oder Scan-Name, lange Zahlenfolge oder ein Wort mit
 * mehreren Bindestrichen. Beispiele: „Nebenkostenabrechnung_2024“, „IMG 2041“, „scan-2024-03-01“. Nicht: „Mietvertrag“, „WE-12“.
 */
export function siehtNachDateinameAus(titel: string): boolean {
  const t = titel.trim();
  if (/[A-Za-z0-9ÄÖÜäöüß)]_+[A-Za-z0-9ÄÖÜäöüß(]/.test(t)) return true;
  if (/\.(pdf|docx?|odt|txt|jpe?g|png|webp|tiff?|heic)$/i.test(t)) return true;
  if (/^(img|dscn?|dscf|pxl|scan|whatsapp image)[\s-]?\d/i.test(t)) return true;
  if (/\s/.test(t)) return false;
  return /^\d{8,}$/.test(t) || (t.match(/-/g) ?? []).length >= 2;
}

const tag = (datum: string | null | undefined) => (datum && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum.split("-").reverse().join(".") : null);

const ROLLEN_WORT: Record<string, string> = { HAUSGELDABRECHNUNG: "Hausgeldabrechnung", HEIZKOSTENABRECHNUNG: "Heizkostenabrechnung" };

/** „Betriebskostenabrechnung“ aus „Betriebskostenabrechnung_2025_WE_12“ */
function abrechnungswort(dateiname: string | null): string | null {
  if (!dateiname || !nenntAbrechnung(dateiname)) return null;
  return /^.*?abrechnung/i.exec(dateiname)?.[0].replace(/[A-Za-z-]+$/, (w) => w.charAt(0).toUpperCase() + w.slice(1)) ?? null;
}

/** Absender einer Rechnung aus dem Dateinamen: was ohne „Rechnung“, Nummern und Daten übrig bleibt. */
function absenderAus(dateiname: string | null): string | null {
  if (!dateiname || !/rechnung|beleg/i.test(dateiname)) return null;
  const rest = dateiname
    .replace(/\d{1,2}[.-]\d{1,2}[.-]\d{4}|\d{4}[.-]\d{2}[.-]\d{2}/g, " ")
    .split(/[\s,]+/)
    .filter((w) => w && !/^(rechnungs?|rechnungsnr\.?|beleg|nr\.?|no\.?|vom|von|der|die|–|-)$/i.test(w) && !/\d/.test(w))
    .join(" ")
    .trim();
  return /[A-Za-zÄÖÜäöüß]{3,}/.test(rest) ? rest : null;
}

export function schlageTitelVor(a: TitelAngaben): TitelVorschlag | null {
  const datei = a.dateiname ? lesbarerDateiname(a.dateiname) : null;
  const datum = tag(a.datum);
  const ort = a.ort?.name.trim() || null;
  const mitOrt = (text: string) => (ort && !suchtext(text).includes(suchtext(ort)) ? `${text} – ${ort}` : text);
  const titel = baue().slice(0, MAX_TITEL_LAENGE).trim();
  const zweiter = a.dateiname && datei && istLesbar(a.dateiname) && datei !== titel ? datei : null;
  return titel ? { titel, zweiter } : null;

  function vertrag(wort: string): string {
    const zusatz = wort === "Mietvertrag" && a.ort?.mietbeginn ? `ab ${tag(a.ort.mietbeginn)}` : datum ? `vom ${datum}` : null;
    return `${mitOrt(wort)}${zusatz ? ` (${zusatz})` : ""}`;
  }

  function baue(): string {
    const text = datei ? suchtext(datei) : "";
    const ausRolle = ROLLEN_WORT[a.abrechnungsRolle ?? ""] ?? (a.kategorie === "ABRECHNUNG" ? ROLLEN_WORT[a.ki?.dokumentArt ?? ""] : undefined);
    if (a.kategorie === "ABRECHNUNG" || ausRolle || (["KORRESPONDENZ", "SONSTIGES"].includes(a.kategorie) && nenntAbrechnung(datei ?? ""))) {
      const anschreiben = a.abrechnungsRolle === "ANSCHREIBEN";
      const art = a.ort?.abrechnung?.art;
      const wort =
        ausRolle ??
        abrechnungswort(datei) ??
        (art === "HAUSGELD" ? "Hausgeldabrechnung" : art === "NEBENKOSTEN" || a.ort?.art === "mietverhaeltnis" ? "Nebenkostenabrechnung" : "Abrechnung");
      const jahr = a.ort?.abrechnung?.jahr ?? a.ki?.jahr ?? (datei ? jahrAusTitel(datei) : null);
      return mitOrt(`${anschreiben ? "Anschreiben " : ""}${wort}${jahr ? ` ${jahr}` : datum ? ` vom ${datum}` : ""}`);
    }
    if (a.kategorie === "MIETVERTRAG" || a.kategorie === "KAUFVERTRAG") {
      if (/^nachtrag/.test(text)) return vertrag("Nachtrag");
      if (/aufhebung/.test(text)) return vertrag("Aufhebungsvertrag");
      return vertrag(a.kategorie === "KAUFVERTRAG" ? "Kaufvertrag" : "Mietvertrag");
    }
    if (a.kategorie === "RECHNUNG") {
      const absender = a.ki?.absender?.trim() || absenderAus(datei);
      return [absender ? `Rechnung ${absender}` : mitOrt("Rechnung"), datum].filter(Boolean).join(" – ");
    }
    if (a.kategorie === "PROTOKOLL") {
      const wort = /ubergabe/.test(text) ? "Übergabeprotokoll" : /versammlung/.test(text) ? "Protokoll Eigentümerversammlung" : "Protokoll";
      return mitOrt(`${wort}${datum ? ` vom ${datum}` : ""}`);
    }
    if (a.kategorie === "MIETSPIEGEL") {
      const jahr = datei ? jahrAusTitel(datei) : null;
      return mitOrt(`Mietspiegel${jahr ? ` ${jahr}` : ""}`);
    }
    if (datei) return mitOrt(datei);
    if (a.kategorie === "KORRESPONDENZ") return mitOrt(`Schreiben${datum ? ` vom ${datum}` : ""}`);
    const wort = a.kategorie === "SONSTIGES" ? "Dokument" : (KATEGORIE_BEZEICHNUNG[a.kategorie] ?? "Dokument");
    return [mitOrt(wort), datum].filter(Boolean).join(" – ");
  }
}
