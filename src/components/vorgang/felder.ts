// Felder zum Vorgang (Paket „vorgang“).

import { KATEGORIE_OPTIONEN, TITEL_HINWEIS } from "@/components/dokumente/felder";
import type { FeldDefinition } from "@/components/formular/typen";
import { VORGANG_TEXT, vorgangSchluessel, type Bezug } from "@/lib/vorgang/vorgang";

/** Hochladen am Vorgang; der Ort kommt vom Vorgang. */
export const vorgangDokumentFelder: FeldDefinition[] = [
  { name: "datei", beschriftung: "Datei", typ: "datei", fotosAlsPdf: true, pflicht: true, breit: true, hinweis: "PDF, JPEG, PNG, WebP, TIFF oder Text, höchstens 25 MB. Mehrere Fotos werden ein PDF." },
  { name: "titel", beschriftung: "Titel", breit: true, hinweis: TITEL_HINWEIS, titelVorschlag: {} },
  { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: KATEGORIE_OPTIONEN, pflicht: true },
  { name: "datum", beschriftung: "Datum", typ: "datum", hinweis: "Datum des Schreibens" },
];

export const bezugTexte = (b: Bezug) => (b.art === "abrechnung" ? { einzahl: "Abrechnung", am: "an der Abrechnung" } : VORGANG_TEXT[b.art]);
export const bezugWert = (b: Bezug) => vorgangSchluessel(b);

/** „2 E-Mails und 1 Dokument“; null, wenn es nichts gibt */
export function postText(z: { emails: number; dokumente: number }): string | null {
  const teile = [z.emails > 0 && `${z.emails} ${z.emails === 1 ? "E-Mail" : "E-Mails"}`, z.dokumente > 0 && `${z.dokumente} ${z.dokumente === 1 ? "Dokument" : "Dokumente"}`].filter(Boolean);
  return teile.length ? teile.join(" und ") : null;
}

/** Satz für die Rückfrage vor dem Löschen eines Vorgangs */
export function postBleibtText(z: { emails: number; dokumente: number }): string {
  const t = postText(z);
  return t ? ` Zugeordnet: ${t}. ${z.emails + z.dokumente === 1 ? "Der Eintrag bleibt an seinem Ort, nur die Zuordnung fällt" : "Sie bleiben an ihrem Ort, nur die Zuordnung fällt"} weg.` : "";
}

/** Zahlen aus einer geladenen Liste; was am Vorgang selbst eingetragen ist (Anlass, Kündigungsschreiben), zählt nicht als Zuordnung */
export const postZahl = (eintraege: readonly { art: "email" | "dokument"; vermerk: string | null }[]) => {
  const zugeordnet = eintraege.filter((x) => x.vermerk === null);
  return { emails: zugeordnet.filter((x) => x.art === "email").length, dokumente: zugeordnet.filter((x) => x.art === "dokument").length };
};

/** Filter „Vorgang“ in Postfach und „Alle Dokumente“ */
export const VORGANG_FILTER_OPTIONEN = [
  { wert: "mit", text: "mit Vorgang" },
  { wert: "ohne", text: "ohne Vorgang" },
];
export const vorgangFilter = (wert: string): boolean | undefined => (wert === "mit" ? true : wert === "ohne" ? false : undefined);
