// Unterschriftsbild in Schreiben (Paket „unterschrift“): die EINZIGE Stelle, die festlegt, in welchen Schreiben und Dokumenten der App
// das hinterlegte Bild stehen darf. Reine Daten und Funktionen.
//
// Regel: Erlaubt ist das Bild nur, wo das Gesetz keine Form oder Textform verlangt. Wo es Schriftform verlangt, muss der Aussteller nach
// § 126 Abs. 1 BGB „eigenhändig durch Namensunterschrift“ unterzeichnen; ein eingesetztes Bild erfüllt das nicht und täuschte darüber.
// Im Zweifel: kein Bild. Einzige Ausnahme mit Bedingung ist der Mietvertrag (Entscheidung des Eigentümers vom 29.12.2026, Paket
// „vertragpdf“): nur unbefristet und ohne Staffel- oder Indexmiete, siehe `mietvertragBildHindernis`. Eine neue Art von Schreiben bekommt hier einen Eintrag (der Test `arten.test.ts` prüft die Aufrufer).
//
// Gelesen am 27.12.2026 auf gesetze-im-internet.de: §§ 126, 126a, 126b, 127, 286, 388, 550, 551, 556, 557a, 557b, 558a, 560, 568, 631 BGB
// und § 19 BMG; §§ 550, 557a, 557b und 575 BGB erneut am 29.12.2026. Keine Rechtsberatung. Vereinbaren die Parteien im Vertrag eine strengere Form (§ 127 BGB), weiß die App das nicht; die Hilfe
// sagt es.

import { plusJahre } from "@/lib/datum";
import type { Angaben, Werte } from "@/lib/mietvertrag/angaben";

/** Was das Gesetz verlangt; „bedingt“: hängt vom Inhalt ab, ohne dessen Prüfung kein Bild; „zweifel“: keine eindeutige Vorschrift, deshalb kein Bild. */
export type SchreibenForm = "keine" | "textform" | "schriftform" | "bedingt" | "zweifel";

interface Eintrag {
  /** Name in Oberfläche und Protokoll */
  text: string;
  form: SchreibenForm;
  /** Fundstelle, soweit möglich mit Wortlaut */
  norm: string;
}

const eintraege = <K extends string>(e: Record<K, Eintrag>) => e;

/** Schreiben, in denen das Bild stehen darf. */
const MIT_BILD = eintraege({
  ZAHLUNGSERINNERUNG: { text: "Zahlungserinnerung", form: "keine", norm: "keine Formvorschrift; Mahnung im Sinne von § 286 Abs. 1 BGB ist formfrei" },
  MAHNUNG: { text: "Mahnung", form: "keine", norm: "§ 286 Abs. 1 BGB nennt für die Mahnung keine Form" },
  NEBENKOSTENABRECHNUNG: { text: "Nebenkostenabrechnung", form: "textform", norm: "§ 556 Abs. 3 S. 2 BGB: Abrechnung „mitzuteilen“, ohne Form; neue Vorauszahlung nach § 560 Abs. 4 BGB „durch Erklärung in Textform“" },
  KAUTIONSABRECHNUNG: { text: "Abrechnung der Mietkaution", form: "keine", norm: "§ 551 BGB nennt für die Abrechnung keine Form; Aufrechnung nach § 388 BGB „durch Erklärung“" },
  MIETERHOEHUNG: { text: "Mieterhöhungsverlangen", form: "textform", norm: "§ 558a Abs. 1 BGB: „in Textform zu erklären und zu begründen“" },
  INDEXERKLAERUNG: { text: "Anpassung der Indexmiete", form: "textform", norm: "§ 557b Abs. 3 S. 1 BGB: „durch Erklärung in Textform“" },
  KUENDIGUNGSBESTAETIGUNG: { text: "Bestätigung einer Kündigung des Mieters", form: "keine", norm: "keine Formvorschrift; § 568 Abs. 1 BGB gilt der Kündigung selbst, nicht der Bestätigung ihres Eingangs" },
  AUSZUGSBESTAETIGUNG: { text: "Bestätigung des Auszugs", form: "keine", norm: "freiwillig; § 19 BMG verlangt eine Bestätigung nur für den Einzug" },
  TERMINANKUENDIGUNG: { text: "Terminankündigung an den Mieter", form: "keine", norm: "keine Formvorschrift für die Ankündigung einer Reparatur" },
  MIETANGEBOT: { text: "Mietangebot zur Vorlage", form: "keine", norm: "keine Formvorschrift gefunden; das Angebot ist ausdrücklich unverbindlich, der Mietvertrag selbst bleibt ausgeschlossen (§ 550 BGB)" },
  HANDWERKERAUFTRAG: { text: "Auftrag oder Anfrage an einen Handwerker", form: "keine", norm: "§ 631 BGB: Werkvertrag ohne Formvorschrift" },
});

/** Dokumente, bei denen der Inhalt entscheidet (`darfBildTragen`). Eine Vorgabe am Eigentümer gibt es für sie nicht: Der Haken ist nie vorbelegt. */
const BEDINGT = eintraege({
  MIETVERTRAG: { text: "Mietvertrag", form: "bedingt", norm: "unbefristet ohne Formvorschrift; länger als ein Jahr „in schriftlicher Form“ (§ 550 S. 1 BGB), Staffel- und Indexmiete „schriftlich“ (§§ 557a Abs. 1, 557b Abs. 1 BGB), Grund einer Befristung „schriftlich“ (§ 575 Abs. 1 BGB)" },
});

/** Schreiben und Dokumente ohne Bild, auch nicht einstellbar. */
const OHNE_BILD = eintraege({
  VERTRAGSENTWURF: { text: "Entwurf eines Mietvertrags", form: "schriftform", norm: "wie ein befristeter Mietvertrag; der Entwurf ist ausdrücklich nicht unterschrieben" },
  AUFHEBUNGSVERTRAG: { text: "Aufhebungsvertrag", form: "zweifel", norm: "keine ausdrückliche Vorschrift; beide Seiten unterschreiben eigenhändig, zum Nachweis und weil § 568 Abs. 1 BGB für die Kündigung Schriftform verlangt" },
  KUENDIGUNG: { text: "Kündigung", form: "schriftform", norm: "§ 568 Abs. 1 BGB: „bedarf der schriftlichen Form“ (die App erzeugt keine)" },
  WOHNUNGSGEBERBESTAETIGUNG: { text: "Wohnungsgeberbestätigung", form: "schriftform", norm: "§ 19 Abs. 1 S. 2 BMG: Einzug „schriftlich oder gegenüber der Meldebehörde … elektronisch“ zu bestätigen" },
  UEBERGABEPROTOKOLL: { text: "Übergabeprotokoll", form: "zweifel", norm: "keine Formvorschrift; Beweisurkunde, die beide Seiten vor Ort selbst unterschreiben" },
});

export type SchreibenArt = keyof typeof MIT_BILD;
export type BedingteArt = keyof typeof BEDINGT;
/** Arten, nach denen ein Dienst den Einsetzer fragen kann */
export type EinsetzbareArt = SchreibenArt | BedingteArt;
export type ArtOhneBild = keyof typeof OHNE_BILD;
type Art = EinsetzbareArt | ArtOhneBild;

export const UNTERSCHRIFT_ARTEN: Readonly<Record<Art, Eintrag>> = { ...MIT_BILD, ...BEDINGT, ...OHNE_BILD };

/** Arten, für die am Eigentümer eine Vorgabe einstellbar ist, in der Reihenfolge der Oberfläche. */
export const SCHREIBEN_ARTEN = Object.keys(MIT_BILD) as SchreibenArt[];

/** Darf das Bild in jedes Schreiben dieser Art? Beim Mietvertrag nicht, dort entscheidet `darfBildTragen`. Es entscheidet die Form, nicht die Liste, in der der Eintrag steht; Unbekanntes nie. */
export function bildErlaubt(art: string): art is SchreibenArt {
  if (!Object.hasOwn(UNTERSCHRIFT_ARTEN, art)) return false;
  const { form } = UNTERSCHRIFT_ARTEN[art as Art];
  return form === "keine" || form === "textform";
}

/** Gelesene Angaben des Vertrags, aus denen die Bedingung folgt */
export type VertragsForm = Pick<Werte, "beginn" | "verzichtBis"> & { angaben: Pick<Angaben, "mietzeit" | "miete"> };

/**
 * Warum das Bild nicht in diesen Mietvertrag darf (als „weil …“-Satz); null = es darf. Überall, wo das Gesetz Schriftform verlangt, stünde mit
 * einem Bild die Vereinbarung selbst in Frage:
 * - Befristung: § 575 Abs. 1 BGB (Grund „schriftlich“, sonst gilt der Vertrag als auf unbestimmte Zeit geschlossen) und § 550 S. 1 BGB.
 * - Kündigungsverzicht über ein Jahr: bindet länger als ein Jahr, § 550 S. 1 BGB (ohne Schriftform gilt der Vertrag für unbestimmte Zeit). Gerechnet
 *   ab Mietbeginn; fehlt eine der beiden Angaben, ist die Dauer unbekannt, also kein Bild.
 * - Staffelmiete § 557a Abs. 1 BGB, Indexmiete § 557b Abs. 1 BGB: „schriftlich“ zu vereinbaren.
 * Freitext (Sondervereinbarungen) kann die App nicht prüfen; die Rückfrage weist darauf hin.
 */
export function mietvertragBildHindernis({ angaben, beginn, verzichtBis }: VertragsForm): string | null {
  if (angaben.mietzeit.art !== "UNBEFRISTET") return "der Vertrag befristet ist (§§ 550, 575 BGB)";
  if (angaben.miete.erhoehung === "STAFFEL") return "eine Staffelmiete vereinbart ist (§ 557a BGB)";
  if (angaben.miete.erhoehung === "INDEX") return "eine Indexmiete vereinbart ist (§ 557b BGB)";
  if (angaben.miete.erhoehung !== "GESETZLICH") return "die Regelung zur Mieterhöhung unbekannt ist";
  if (angaben.mietzeit.verzicht && !(beginn && verzichtBis && verzichtBis < plusJahre(beginn, 1))) return "der Kündigungsverzicht länger als ein Jahr dauert (§ 550 BGB)";
  return null;
}

/** Darf das Bild in genau dieses Schreiben? Für den Mietvertrag nur mit seinen Angaben, ohne sie nie. */
export function darfBildTragen(art: string, vertrag?: VertragsForm): boolean {
  return art === "MIETVERTRAG" ? vertrag !== undefined && mietvertragBildHindernis(vertrag) === null : bildErlaubt(art);
}

const glatt = (text: string | null | undefined) => (text ?? "").trim().replace(/\s+/g, " ");

/**
 * Nennt der Vertrag genau diesen Eigentümer als einzigen Vermieter? Seine Parteien sind frei änderbar und können vom Bestand abweichen. Ein
 * Vertreter, der nicht am Eigentümer steht, unterschriebe selbst; dann gehört dessen Bild nicht in den Vertrag.
 */
export function istAlleinigerVermieter(a: Pick<Angaben, "vermieter" | "weitereVermieter">, e: { name: string; vertretenDurch: string | null }): boolean {
  const vertreter = glatt(a.vermieter.vertreter);
  return a.weitereVermieter.length === 0 && glatt(a.vermieter.name) === glatt(e.name) && (vertreter === "" || vertreter === glatt(e.vertretenDurch));
}

export const artText = (art: Art): string => UNTERSCHRIFT_ARTEN[art].text;

/** Was die Dialoge brauchen: wessen Bild sich einsetzen lässt und wo der Haken vorbelegt ist. Ohne Bild und ohne Recht gibt es keine Wahl (null). */
export interface UnterschriftWahl {
  eigentuemerId: string;
  name: string;
  vertretenDurch: string | null;
  vorgaben: SchreibenArt[];
}

/**
 * Eigentümer, dessen Unterschrift in Frage kommt: Das Schreiben hat genau einen Vermieter, und der ist ein zugeordneter Eigentümer (der
 * Betreiber als Ersatz hat keine Id). Bei mehreren müsste jeder selbst entscheiden; dann gibt es kein Bild.
 */
export function einzigerEigentuemer(vermieter: readonly { id: string }[]): string | null {
  return vermieter.length === 1 && vermieter[0].id ? vermieter[0].id : null;
}
