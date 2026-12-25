// Ein Dokument, wie Dokumentauswahl und Dokumentenliste es brauchen (Paket „dokumente2“): nur einfache Werte, damit der
// Eintrag an Client-Komponenten gehen kann. Gebaut wird er auf dem Server in `src/server/dokumente/eintrag.ts`.

import type { OrtArt } from "@/lib/dokument-ort";

/** Vertrag: von beiden Seiten, von einer Seite oder gar nicht unterschrieben (das von der App erzeugte PDF). */
export type Unterschrift = "unterschrieben" | "teilweise" | "entwurf";

export interface DokumentOrt {
  art: OrtArt;
  id: string;
  /** Bezeichnung der Einheit; leer am Wohnobjekt */
  einheit?: string;
  objekt?: { id: string; name: string };
  /** Beginn des Mietverhältnisses, „JJJJ-MM-TT“ */
  mietbeginn?: string;
}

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
  ort: DokumentOrt | null;
  abrechnungsRolle: string | null;
  /** Abrechnungsjahr, wenn das Dokument an einer Abrechnung hängt */
  abrechnungJahr: number | null;
  fuerMieter: boolean;
  unterschrift: Unterschrift | null;
  /** Vorgang, aus dem die App das Dokument erzeugt hat, z. B. „Abrechnung:<id>“; sonst null */
  vorgang: string | null;
  /** Selbstauskunft oder Nachweis eines Mieters (Paket „interessenten“): Inhalt nur für Bearbeiter in der Web-Oberfläche */
  geschuetzt: boolean;
  /** Löschdatum „JJJJ-MM-TT“ oder null */
  loeschenAb: string | null;
  /** Paket „nacharbeit8“: hängt an einer Buchung oder als Angebot bzw. Rechnung an einem Schaden */
  beleg: boolean;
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

/** Was eine Liste am Ort dazusagen muss, damit er eindeutig ist. */
export interface OrtGenauigkeit {
  /** Dokumente mehrerer Orte: Einheiten mit Bezeichnung */
  mehrereOrte: boolean;
  /** mehrere Wohnobjekte: dazu der Name des Objekts („WE 1“ gibt es in jedem Haus) */
  mehrereObjekte: boolean;
  /** mehrere Mietverhältnisse: Einheit und Mietbeginn */
  mehrereMietverhaeltnisse: boolean;
}
export const ORT_KURZ: OrtGenauigkeit = { mehrereOrte: false, mehrereObjekte: false, mehrereMietverhaeltnisse: false };

export function ortGenauigkeit(dokumente: readonly Pick<DokumentEintrag, "ort">[]): OrtGenauigkeit {
  const orte = dokumente.flatMap((d) => (d.ort ? [d.ort] : []));
  const mehrere = (werte: (string | undefined)[]) => new Set(werte.filter(Boolean)).size > 1;
  return {
    mehrereOrte: mehrere(orte.map((o) => `${o.art}:${o.id}`)),
    mehrereObjekte: mehrere(orte.map((o) => o.objekt?.id)),
    mehrereMietverhaeltnisse: mehrere(orte.map((o) => (o.art === "mietverhaeltnis" ? o.id : undefined))),
  };
}

/**
 * „am Mietverhältnis“, „an der Einheit“, „am Objekt“, „an der Abrechnung 2024“; stehen Dokumente mehrerer Orte in der Liste,
 * mit Bezeichnung: „an der Einheit WE 12“, bei mehreren Häusern „an der Einheit WE 12, Lindenhof“, bei mehreren
 * Mietverhältnissen „am Mietverhältnis WE 12 (ab 01.10.2022)“.
 */
export function ortText(d: Pick<DokumentEintrag, "ort" | "abrechnungJahr">, g: OrtGenauigkeit = ORT_KURZ): string | null {
  const o = d.ort;
  if (!o) return null;
  const haus = g.mehrereObjekte && o.objekt ? `, ${o.objekt.name}` : "";
  const einheit = o.einheit ? ` ${o.einheit}${haus}` : "";
  switch (o.art) {
    case "mietverhaeltnis":
      return g.mehrereMietverhaeltnisse ? `am Mietverhältnis${einheit}${o.mietbeginn ? ` (ab ${o.mietbeginn.split("-").reverse().join(".")})` : ""}` : "am Mietverhältnis";
    case "wohnung":
      return `an der Einheit${g.mehrereOrte ? einheit : ""}`;
    case "wohnobjekt":
      return `am Objekt${g.mehrereObjekte && o.objekt ? ` ${o.objekt.name}` : ""}`;
    case "abrechnung":
      return `an der Abrechnung${d.abrechnungJahr ? ` ${d.abrechnungJahr}` : ""}${g.mehrereMietverhaeltnisse || g.mehrereObjekte ? einheit : ""}`;
    default:
      return null;
  }
}

/** Neueste zuerst: nach Datum des Dokuments (ohne Datum: Tag des Ablegens), dann nach dem Ablegen, dann nach Id. */
export function neuesteZuerst(a: DokumentEintrag, b: DokumentEintrag): number {
  const tag = (d: DokumentEintrag) => d.datum ?? d.erstelltAm.slice(0, 10);
  return tag(b).localeCompare(tag(a)) || b.erstelltAm.localeCompare(a.erstelltAm) || a.id.localeCompare(b.id);
}
