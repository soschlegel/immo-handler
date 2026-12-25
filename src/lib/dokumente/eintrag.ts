// Ein Dokument, wie Dokumentauswahl und Dokumentenliste es brauchen (Paket „dokumente2“): nur einfache Werte, damit der
// Eintrag an Client-Komponenten gehen kann. Gebaut wird er auf dem Server in `src/server/dokumente/eintrag.ts`.

import type { OrtArt } from "@/lib/dokument-ort";

/** Vertrag: von beiden Seiten, von einer Seite oder gar nicht unterschrieben (das von der App erzeugte PDF). */
export type Unterschrift = "unterschrieben" | "teilweise" | "entwurf";

export interface DokumentEintrag {
  id: string;
  titel: string;
  kategorie: string;
  /** Datum des Dokuments, „JJJJ-MM-TT“ */
  datum: string | null;
  /** Zeitpunkt des Ablegens (ISO) */
  erstelltAm: string;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  ort: { art: OrtArt; id: string } | null;
  abrechnungsRolle: string | null;
  /** Abrechnungsjahr, wenn das Dokument an einer Abrechnung hängt */
  abrechnungJahr: number | null;
  fuerMieter: boolean;
  unterschrift: Unterschrift | null;
  /** Vorgang, aus dem die App das Dokument erzeugt hat, z. B. „Abrechnung:<id>“; sonst null */
  vorgang: string | null;
}

export type StandTon = "warnung" | "erfolg" | "akzent";

const NENNT_ENTWURF = /\bentwurf\b|(nicht|noch nicht|ohne) unterschr/i;

/** Der Titel selbst sagt, dass es ein Entwurf ist („… – Entwurf, noch nicht unterschrieben“). */
export const nenntEntwurf = (titel: string) => NENNT_ENTWURF.test(titel);

/** Abzeichen für den Stand: Entwurf, unterschrieben, für Mieter freigegeben. */
export function standVon(d: Pick<DokumentEintrag, "titel" | "unterschrift" | "fuerMieter">): { text: string; ton: StandTon }[] {
  return [
    ...(d.unterschrift === "unterschrieben"
      ? [{ text: "unterschrieben", ton: "erfolg" as const }]
      : d.unterschrift === "teilweise"
        ? [{ text: "teilweise unterschrieben", ton: "warnung" as const }]
        : d.unterschrift === "entwurf" || nenntEntwurf(d.titel)
          ? [{ text: "Entwurf", ton: "warnung" as const }]
          : []),
    ...(d.fuerMieter ? [{ text: "für Mieter freigegeben", ton: "akzent" as const }] : []),
  ];
}

/** „am Mietverhältnis“, „an der Einheit“, „am Objekt“, „an der Abrechnung 2024“. */
export function ortText(d: Pick<DokumentEintrag, "ort" | "abrechnungJahr">): string | null {
  switch (d.ort?.art) {
    case "mietverhaeltnis":
      return "am Mietverhältnis";
    case "wohnung":
      return "an der Einheit";
    case "wohnobjekt":
      return "am Objekt";
    case "abrechnung":
      return d.abrechnungJahr ? `an der Abrechnung ${d.abrechnungJahr}` : "an der Abrechnung";
    default:
      return null;
  }
}

/** Neueste zuerst: nach Datum des Dokuments (ohne Datum: Tag des Ablegens), dann nach dem Ablegen, dann nach Id. */
export function neuesteZuerst(a: DokumentEintrag, b: DokumentEintrag): number {
  const tag = (d: DokumentEintrag) => d.datum ?? d.erstelltAm.slice(0, 10);
  return tag(b).localeCompare(tag(a)) || b.erstelltAm.localeCompare(a.erstelltAm) || a.id.localeCompare(b.id);
}
