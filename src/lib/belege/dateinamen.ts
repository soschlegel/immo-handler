// Sichere, sprechende Dateinamen für den Export der Jahresmappe (ZIP). Reine Funktionen.
// Form: Ordner je Art, darin „JJJJ-MM-TT_Titel.ext“; keine Pfadzeichen, keine Steuerzeichen, keine reservierten
// Windows-Namen, höchstens 80 Zeichen für den Titel, eindeutig ohne Rücksicht auf Groß-/Kleinschreibung.

import { datumZuEingabe } from "@/lib/datum";
import type { Sicht } from "./jahr";
import type { DokumentGruppe, MappenBereich } from "./typen";

export const ORDNER: Record<DokumentGruppe, string> = {
  rechnung: "Rechnungen",
  abrechnung: "Abrechnungen",
  korrespondenz: "Bescheide_und_Korrespondenz",
  sonstiges: "Sonstiges",
};

const ENDUNG_NACH_TYP: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/tiff": "tif",
  "text/plain": "txt",
};

const RESERVIERT = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** Ein Namensteil ohne Pfad- und Steuerzeichen; Leerraum wird zu „_“. Leer → „Dokument“. */
export function sichererTeil(text: string, max = 80): string {
  let t = text
    .normalize("NFC")
    .replace(/\s+/g, "_")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/_+/g, "_")
    .replace(/^[._-]+|[._ -]+$/g, "");
  if ([...t].length > max) t = [...t].slice(0, max).join("").replace(/[._ -]+$/g, "");
  if (!t || RESERVIERT.test(t)) t = t ? `${t}_` : "Dokument";
  return t;
}

/** Endung aus dem ursprünglichen Dateinamen (nur Buchstaben/Ziffern, bis 5 Zeichen), sonst aus dem Typ. */
export function endung(dateiname: string, mimeTyp: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(dateiname);
  return (m?.[1] ?? ENDUNG_NACH_TYP[mimeTyp] ?? "bin").toLowerCase();
}

/** Vergibt eindeutige Pfade; ein schon vergebener Name bekommt „_2“, „_3“ … vor der Endung. */
export class PfadVergabe {
  private readonly vergeben = new Set<string>();

  pfad(ordner: string, datum: Date, titel: string, dateiname: string, mimeTyp: string): string {
    const basis = `${datumZuEingabe(datum)}_${sichererTeil(titel)}`;
    const ext = endung(dateiname, mimeTyp);
    for (let n = 1; ; n++) {
      const kandidat = `${ordner}/${basis}${n > 1 ? `_${n}` : ""}.${ext}`;
      if (!this.vergeben.has(kandidat.toLowerCase())) {
        this.vergeben.add(kandidat.toLowerCase());
        return kandidat;
      }
    }
  }
}

/**
 * Name der Exportdatei, z. B. „Jahresmappe_2025_steuerlich_Lindenhof.zip“ bzw. „Jahresmappe_2025_angefallen_gesamt.pdf“;
 * mit Eigentümer (Paket „eigentuemer“) zusätzlich dessen Name, z. B. „Jahresmappe_2025_steuerlich_gesamt_Anna_Beispiel.zip“.
 * Paket „nachzug2“: „Jahresmappe_“ statt „Belege_“ (wie die Seite); Adresse `/belege` und Feldnamen bleiben.
 */
export function exportDateiname(
  jahr: number,
  sicht: Sicht,
  bereich: MappenBereich,
  bereichTitel: string,
  format: "zip" | "pdf",
  eigentuemer?: string,
): string {
  const teil = bereich.art === "gesamt" ? "gesamt" : sichererTeil(bereichTitel, 60);
  return `Jahresmappe_${jahr}_${sicht}_${teil}${eigentuemer ? `_${sichererTeil(eigentuemer, 40)}` : ""}.${format}`;
}
