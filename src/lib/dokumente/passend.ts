// Welche Dokumente eine Dokumentauswahl zuerst zeigt (Paket „dokumente2“, Baustein `src/components/ui/dokumentauswahl.tsx`).
// Reine Funktionen. „Passend“ steht oben in einer eigenen Gruppe, alles andere hinter „Weitere Dokumente anzeigen“. Was
// fachlich ausgeschlossen ist, lässt schon der Dienst weg (`src/server/dokumente/auswahl-bedingungen.ts`); die letzte Spalte
// nennt es der Vollständigkeit halber, mit * auch hier geprüft.
//
// | Verwendung         | Dialog                                    | passend                                                   | nie angeboten |
// |--------------------|-------------------------------------------|-----------------------------------------------------------|---------------|
// | mietvertrag        | unterschriebenes Exemplar Mietvertrag     | MIETVERTRAG, Titel nennt Mietvertrag; keine Entwürfe      | von der App erzeugte Vertrags-PDFs*, schon verknüpfte |
// | aufhebungsvertrag  | unterschriebenes Exemplar Aufhebung       | Titel nennt Aufhebung; keine Entwürfe                     | wie oben* |
// | vertragsanlage     | Nachtrag oder Anlage                      | Titel nennt Nachtrag, Anlage, Hausordnung, Vereinbarung   | wie oben, schon verknüpfte |
// | kuendigung         | Dokument der Kündigung                    | Titel nennt Kündigung; KORRESPONDENZ der letzten zwölf Monate ohne Angebote, Rechnungen, Abrechnungen | von der App erzeugte Schreiben*; andere Kategorien als Korrespondenz, Sonstiges, Mietvertrag |
// | nebenkostenanlage  | Anlage zum Nebenkosten-Schreiben          | Abrechnungen des Abrechnungsjahrs, Heizkosten zuerst      | alles außer PDF*, Anschreiben |
// | schaden            | Dokument am Schaden verknüpfen            | RECHNUNG, Titel nennt Angebot, Rechnung, Kostenvoranschlag, Gutachten | schon verknüpfte |
// | buchungsbeleg      | Beleg einer Buchung                       | RECHNUNG und ABRECHNUNG aus dem Jahr der Buchung oder dem Jahr davor | anderer Ort |
// | abschreibungsbeleg | Beleg einer Abschreibung (Gebäude)        | KAUFVERTRAG                                               | anderer Ort |
// | anschaffungsbeleg  | Beleg eines Wirtschaftsguts               | RECHNUNG                                                  | anderer Ort |
// | vertragsbeleg      | Beleg eines Vertrags (Versicherung …)     | Titel nennt Police, Versicherung, Vertrag; keine Mietverträge | anderer Ort |
// | unterlage          | Punkt der Unterlagenliste (Kaufkandidat)  | Titel nennt ein Wort des Punkts (`stichwort`)             | Fotos |
// | papierprotokoll    | Scan des Papierprotokolls                 | PROTOKOLL, Titel nennt Protokoll oder Übergabe            | – |
// | mietspiegel        | Mietspiegel zur Vergleichsmiete           | alle                                                      | andere Kategorien |
// | mailanhang         | Anhang einer ausgehenden E-Mail           | KORRESPONDENZ, ABRECHNUNG und von der App erzeugte Schreiben | geschützte; am Schreiben an Mieter: anderer Ort |
// | vorgang            | Dokument an Aufgabe, Neuvermietung, Interessent, Kündigung | alle                                    | geschützte; was schon zu einem Vorgang gehört |

import { nenntAbrechnung, listenJahr } from "./abschnitt";
import { nenntEntwurf, neuesteZuerst, type DokumentEintrag } from "./eintrag";
import { suchtext } from "./suchtext";

export const VERWENDUNGEN = [
  "mietvertrag",
  "aufhebungsvertrag",
  "vertragsanlage",
  "kuendigung",
  "nebenkostenanlage",
  "schaden",
  "buchungsbeleg",
  "abschreibungsbeleg",
  "anschaffungsbeleg",
  "vertragsbeleg",
  "unterlage",
  "papierprotokoll",
  "mietspiegel",
  "mailanhang",
  "vorgang",
] as const;
export type Verwendung = (typeof VERWENDUNGEN)[number];

export interface PassendKontext {
  /** heutiger Tag, „JJJJ-MM-TT“ (Kündigung: letzte zwölf Monate) */
  heute?: string;
  /** Abrechnungsjahr bzw. Jahr der Buchung */
  jahr?: number;
  /** Bezeichnung des Punkts der Unterlagenliste */
  stichwort?: string;
}

const nennt = (d: DokumentEintrag, wort: RegExp) => wort.test(suchtext(`${d.titel} ${d.dateiname}`));
const istEntwurf = (d: DokumentEintrag) => d.unterschrift === "entwurf" || nenntEntwurf(d.titel);
/** Erzeugtes Vertrags-PDF, auch wenn der Vertrag inzwischen auf ein neueres zeigt. */
const erzeugterVertrag = (d: DokumentEintrag) => d.unterschrift === "entwurf" || /^(Mietvertragsentwurf|Aufhebungsvertrag):/.test(d.vorgang ?? "");

function vorEinemJahr(heute: string): string {
  return `${Number(heute.slice(0, 4)) - 1}${heute.slice(4)}`;
}

/** Wortanfänge eines Punkts, nach denen gesucht wird: Wörter ab sechs Buchstaben ohne Endung („Protokolle“ findet „Protokoll“), ohne Klammern. */
const stichworte = (text: string) =>
  suchtext(text.replace(/\(.*?\)/g, " "))
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 6 && !/^(letzte|letzten|nachweis|auskunft|unterlagen)$/.test(w))
    .map((w) => w.slice(0, Math.max(6, w.length - 3)));

/** Fachlich ausgeschlossen (Spalte „nie angeboten“, mit *). */
export function istWaehlbar(v: Verwendung, d: DokumentEintrag): boolean {
  switch (v) {
    case "mietvertrag":
    case "aufhebungsvertrag":
      return !erzeugterVertrag(d);
    case "kuendigung":
      return d.vorgang === null && d.unterschrift !== "entwurf";
    case "nebenkostenanlage":
      return d.mimeTyp === "application/pdf";
    default:
      return true;
  }
}

export function istPassend(v: Verwendung, d: DokumentEintrag, k: PassendKontext = {}): boolean {
  switch (v) {
    case "mietvertrag":
      return !istEntwurf(d) && !nennt(d, /aufhebung/) && (d.kategorie === "MIETVERTRAG" || nennt(d, /\bmietvertrag/));
    case "aufhebungsvertrag":
      return !istEntwurf(d) && nennt(d, /aufhebung/);
    case "vertragsanlage":
      return !istEntwurf(d) && nennt(d, /\b(nachtrag|anlage|hausordnung|vereinbarung|zusatz)/);
    case "kuendigung":
      return nennt(d, /kundigung/) || (d.kategorie === "KORRESPONDENZ" && !nennt(d, /(angebot|rechnung|kostenvoranschlag)/) && (!k.heute || (d.datum ?? d.erstelltAm.slice(0, 10)) >= vorEinemJahr(k.heute)));
    case "nebenkostenanlage":
      return (d.kategorie === "ABRECHNUNG" || nenntAbrechnung(d.titel) || d.abrechnungsRolle === "HEIZKOSTENABRECHNUNG") && (k.jahr === undefined || listenJahr(d) === k.jahr);
    case "schaden":
      return d.kategorie === "RECHNUNG" || (d.kategorie !== "ABRECHNUNG" && !nenntAbrechnung(d.titel) && nennt(d, /(angebot|\brechnung|kostenvoranschlag|gutachten)/));
    case "buchungsbeleg":
      return ["RECHNUNG", "ABRECHNUNG"].includes(d.kategorie) && (k.jahr === undefined || [k.jahr, k.jahr - 1].includes(listenJahr(d)));
    case "abschreibungsbeleg":
      return d.kategorie === "KAUFVERTRAG";
    case "anschaffungsbeleg":
      return d.kategorie === "RECHNUNG";
    case "vertragsbeleg":
      return d.kategorie !== "MIETVERTRAG" && nennt(d, /(police|versicherung|vertrag)/) && !nennt(d, /(mietvertrag|aufhebung)/);
    case "unterlage": {
      const worte = stichworte(k.stichwort ?? "");
      return worte.some((w) => suchtext(`${d.titel} ${d.dateiname}`).includes(w));
    }
    case "papierprotokoll":
      return d.kategorie === "PROTOKOLL" || nennt(d, /(protokoll|ubergabe)/);
    case "mietspiegel":
    case "vorgang":
      return true;
    case "mailanhang":
      return d.kategorie === "KORRESPONDENZ" || d.kategorie === "ABRECHNUNG" || d.vorgang !== null;
  }
}

/** Reihenfolge der Gruppe „Passend“: neueste zuerst; bei der Anlage die Heizkostenabrechnung des Messdienstes vorweg. */
export function sortiertPassende(v: Verwendung, liste: readonly DokumentEintrag[]): DokumentEintrag[] {
  const vorweg = (d: DokumentEintrag) => Number(v === "nebenkostenanlage" && d.abrechnungsRolle === "HEIZKOSTENABRECHNUNG");
  return [...liste].sort((a, b) => vorweg(b) - vorweg(a) || neuesteZuerst(a, b));
}
