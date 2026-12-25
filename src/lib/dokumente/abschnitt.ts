// In welchem Abschnitt der Dokumentenliste ein Dokument steht (Paket „dokumente2“). Reine Funktionen; abgeleitet aus
// Kategorie, Ort, Titel und Dateityp, ohne eigene Spalte. Die erste passende Zeile gilt:
//
// | Bedingung                                                              | Abschnitt            |
// |------------------------------------------------------------------------|----------------------|
// | geschützt (Selbstauskunft und Nachweise zum Vertragsschluss)            | Verträge             |
// | hängt an einer Abrechnung, Kategorie ABRECHNUNG                        | Abrechnungen         |
// | KORRESPONDENZ oder SONSTIGES, Titel beginnt mit einem Abrechnungswort   | Abrechnungen         |
// | MIETVERTRAG, KAUFVERTRAG, unterschriebenes oder erzeugtes Vertrags-PDF  | Verträge             |
// | KORRESPONDENZ, Titel beginnt mit Mietvertrag/Aufhebungsvertrag/Nachtrag | Verträge             |
// | KORRESPONDENZ (auch von der App erzeugte Schreiben)                    | Schreiben            |
// | FOTO, GRUNDRISS, PROTOKOLL; SONSTIGES als Bild                          | Fotos und Protokolle |
// | alles andere (RECHNUNG, SONSTIGES, EXPOSE, KAUFEXPOSE, MIETSPIEGEL)     | Sonstiges            |
//
// Das Wort muss am Anfang stehen: „Widerspruch gegen die Nebenkostenabrechnung“ ist ein Schreiben.

import { dokumentJahr, jahrAusTitel } from "@/lib/belege/jahr";
import type { DokumentEintrag } from "./eintrag";
import { suchtext } from "./suchtext";

export const ABSCHNITTE = ["vertraege", "abrechnungen", "schreiben", "fotos", "sonstiges"] as const;
export type Abschnitt = (typeof ABSCHNITTE)[number];

export const ABSCHNITT_TITEL: Record<Abschnitt, string> = {
  vertraege: "Verträge",
  abrechnungen: "Abrechnungen",
  schreiben: "Schreiben",
  fotos: "Fotos und Protokolle",
  sonstiges: "Sonstiges",
};

const ABRECHNUNGSWORT = /^((betriebs|neben|heiz|warmwasser)(kosten)? und )?((betriebs|neben|heiz|wasser|warmwasser)kosten|hausgeld|einzel|jahres|heizungs|wasser)abrechnung\b/;
const HAUSGELDWORT = /^hausgeld(einzel)?abrechnung\b/;
const VERTRAGSWORT = /^(mietvertrag|aufhebungsvertrag|mietaufhebungsvertrag|nachtrag)\b/;

/** Der Titel beginnt mit einem Wort wie „Nebenkostenabrechnung“ (Unterstriche und Bindestriche zählen als Leerzeichen). */
export const nenntAbrechnung = (titel: string) => ABRECHNUNGSWORT.test(suchtext(titel));
export const nenntHausgeld = (titel: string) => HAUSGELDWORT.test(suchtext(titel));

type Angaben = Pick<DokumentEintrag, "titel" | "kategorie" | "mimeTyp" | "abrechnungJahr" | "ort" | "unterschrift"> & { geschuetzt?: boolean };

export function abschnittVon(d: Angaben): Abschnitt {
  if (d.geschuetzt) return "vertraege";
  const brief = d.kategorie === "KORRESPONDENZ";
  if (d.ort?.art === "abrechnung" || d.kategorie === "ABRECHNUNG") return "abrechnungen";
  if ((brief || d.kategorie === "SONSTIGES") && nenntAbrechnung(d.titel)) return "abrechnungen";
  if (d.kategorie === "MIETVERTRAG" || d.kategorie === "KAUFVERTRAG" || d.unterschrift) return "vertraege";
  if (brief) return VERTRAGSWORT.test(suchtext(d.titel)) ? "vertraege" : "schreiben";
  if (["FOTO", "GRUNDRISS", "PROTOKOLL"].includes(d.kategorie)) return "fotos";
  if (d.kategorie === "SONSTIGES" && d.mimeTyp.startsWith("image/")) return "fotos";
  return "sonstiges";
}

/**
 * Jahr, unter dem ein Dokument in der Liste steht: das Abrechnungsjahr; bei Abrechnungen ohne Verknüpfung das Jahr im
 * Titel (die Abrechnung 2024 trägt ein Datum aus 2025); sonst wie in der Jahresmappe, Sicht „angefallen“.
 */
export function listenJahr(d: Angaben & Pick<DokumentEintrag, "datum" | "erstelltAm">): number {
  const ausTitel = d.abrechnungJahr === null && abschnittVon(d) === "abrechnungen" ? jahrAusTitel(d.titel) : null;
  if (ausTitel !== null) return ausTitel;
  return dokumentJahr({ datum: d.datum ? new Date(`${d.datum}T00:00:00Z`) : null, erstelltAm: new Date(d.erstelltAm), abrechnungJahr: d.abrechnungJahr }, "angefallen").jahre[0];
}
