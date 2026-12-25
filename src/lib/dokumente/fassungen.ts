// Fassungen eines Dokuments (Paket „dokumente2“): Gleichartige Dokumente am selben Ort zeigt die App als EINEN Eintrag, die
// neueste Fassung vorn, ältere eingeklappt. Reine Anzeige – nichts wird gelöscht oder geändert, jede Fassung bleibt einzeln
// erreichbar. Im Zweifel wird NICHT zusammengefasst.
//
// 1. Sicherer Fall – derselbe Vorgang: Die App hat das Dokument aus demselben Vorgang noch einmal erzeugt (dieselbe
//    Nebenkostenabrechnung, Kündigungsbestätigung, Kautionsabrechnung …; `vorgang` kommt aus dem AuditLog). Neueste Fassung =
//    zuletzt erzeugt, egal welches Datum im Schreiben steht.
// 2. Hochgeladene Dokumente nur, wenn alles davon stimmt:
//    - gleicher Ort, gleiche Kategorie, gleiche Rolle in der Abrechnung, kein Bild (mehrere Fotos sind Seiten, keine Fassungen)
//    - der Titel nennt eine Abrechnung oder einen Vertrag, und der Ort legt fest, für wen er gilt:
//      | Titel beginnt mit                                   | am Mietverhältnis, an der Abrechnung | an der Einheit | am Objekt |
//      | Neben-, Betriebs-, Heizkosten-, Einzelabrechnung …  | ja                                   | nein (Mieterwechsel) | nein |
//      | Hausgeldabrechnung                                  | ja                                   | ja             | nein (mehrere Einheiten) |
//      | Mietvertrag, Aufhebungsvertrag                      | ja                                   | nein           | nein      |
//      | Kaufvertrag                                         | –                                    | ja             | nein      |
//    - gleiches Bezugsjahr: bei Abrechnungen das Jahr im Titel (an einer Abrechnung steht es fest), bei Verträgen das Jahr
//      des Datums; fehlt es, bleibt das Dokument für sich
//    - gleicher Titel nach `titelKern` (Groß/Klein, Unterstriche, Endung, Zähler „(2)“, angehängtes Datum)
// Nie zusammengefasst: Rechnungen, sonstige Schreiben, Fotos, Nachträge und alles, was als unterschrieben gekennzeichnet ist.
//
// Beispiele:   „Nebenkostenabrechnung_2024“ und „Nebenkostenabrechnung 2024 (2)“ am selben Mietverhältnis → Fassungen
// Gegenbeispiele: „Nebenkostenabrechnung_2023“ / „…_2024“ · Hausgeld- / Nebenkostenabrechnung 2024 · gleicher Titel an zwei
//              Mietverhältnissen · „Rechnung (1)“ / „Rechnung (2)“ · „Schreiben 01.03.2026“ / „Schreiben 05.04.2026“

import { jahrAusTitel } from "@/lib/belege/jahr";
import { nenntAbrechnung, nenntHausgeld } from "./abschnitt";
import { neuesteZuerst, type DokumentEintrag } from "./eintrag";
import { suchtext } from "./suchtext";

export interface Fassungen<T> {
  neueste: T;
  /** ältere Fassungen, neueste zuerst; leer bei einem einzelnen Dokument */
  aeltere: T[];
}

/** Titel ohne Endung, Zähler „(2)“ und – nur wenn der Rest noch ein Jahr nennt – ohne angehängtes Datum. */
export function titelKern(titel: string): string {
  const ohne = titel
    .trim()
    .replace(/\.(pdf|docx?|odt|txt|jpe?g|png|webp|tiff?)$/i, "")
    .replace(/[\s_]*\(\d{1,2}\)$/, "");
  const ohneDatum = ohne.replace(/[\s_,–-]*(\b(vom|stand)[\s_]+)?(\d{1,2}[._-]\d{1,2}[._-]\d{4}|\d{4}[._-]\d{2}[._-]\d{2})$/i, "");
  return suchtext(jahrAusTitel(ohneDatum) !== null ? ohneDatum : ohne);
}

/** Bezugsjahr eines hochgeladenen Dokuments, wenn es nach der Tabelle oben Fassungen haben kann; sonst null. */
function bezug(d: DokumentEintrag): string | null {
  const ort = d.ort!.art;
  const beimMieter = ort === "mietverhaeltnis" || ort === "abrechnung";
  if (!["ABRECHNUNG", "KORRESPONDENZ", "MIETVERTRAG", "KAUFVERTRAG"].includes(d.kategorie)) return null;
  if (nenntAbrechnung(d.titel)) {
    if (!beimMieter && !(ort === "wohnung" && nenntHausgeld(d.titel))) return null;
    if (ort === "abrechnung") return "abrechnung";
    const jahr = jahrAusTitel(d.titel);
    return jahr === null ? null : String(jahr);
  }
  const text = suchtext(d.titel);
  const vertrag = /^(mietvertrag|aufhebungsvertrag|mietaufhebungsvertrag)\b/.test(text) ? beimMieter : /^kaufvertrag\b/.test(text) && ort === "wohnung";
  return vertrag && d.datum ? d.datum.slice(0, 4) : null;
}

/** Dokumente mit demselben Schlüssel sind Fassungen eines Eintrags; null = steht für sich. */
export function fassungsSchluessel(d: DokumentEintrag): string | null {
  if (!d.ort || d.unterschrift === "unterschrieben" || d.unterschrift === "teilweise") return null;
  const ort = `${d.ort.art}:${d.ort.id}`;
  if (d.vorgang) return `vorgang|${ort}|${d.vorgang}`;
  // Das erzeugte Vertrags-PDF ohne bekannten Vorgang (ältere Einträge): nicht mit Hochgeladenem mischen.
  if (d.unterschrift === "entwurf" || d.mimeTyp.startsWith("image/")) return null;
  const jahr = bezug(d);
  return jahr === null ? null : ["titel", ort, d.kategorie, d.abrechnungsRolle ?? "", jahr, titelKern(d.titel)].join("|");
}

/** Fasst Fassungen zusammen; die Gruppe steht dort, wo ihre erste Fassung in `dokumente` steht. */
export function gruppiereFassungen<T extends DokumentEintrag>(dokumente: readonly T[]): Fassungen<T>[] {
  const gruppen = new Map<string, T[]>();
  for (const d of dokumente) {
    const schluessel = fassungsSchluessel(d) ?? `einzeln|${d.id}`;
    const g = gruppen.get(schluessel);
    if (g) g.push(d);
    else gruppen.set(schluessel, [d]);
  }
  return [...gruppen.values()].map((g) => {
    const [neueste, ...aeltere] = g[0].vorgang ? [...g].sort((a, b) => b.erstelltAm.localeCompare(a.erstelltAm) || a.id.localeCompare(b.id)) : [...g].sort(neuesteZuerst);
    return { neueste, aeltere };
  });
}

/** „1 ältere Fassung“, „2 ältere Fassungen“ */
export const fassungenText = (anzahl: number) => (anzahl === 1 ? "1 ältere Fassung" : `${anzahl} ältere Fassungen`);
