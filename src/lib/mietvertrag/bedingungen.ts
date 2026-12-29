// Vertragsbedingungen einer Neuvermietung (Paket „bedingungen“): Angaben des Mietvertrags, die vor der Übernahme feststehen können. Reine
// Funktionen. Gespeichert wird dasselbe Schema wie am Mietvertragsentwurf (`angabenSchema`), geprüft mit derselben Prüfung (`pruefeAngaben`).
//
// Eine Quelle: Vertragsentwurf am Interessenten und echter Vertragsentwurf entstehen aus derselben Vorbelegung (`vorbelegung`), darüber legt
// `mitBedingungen` die Bedingungen.
//
// Regeln:
// 1. Zu den Bedingungen gehören nur die Pfade in `BEDINGUNGEN`. Vermieter, Mieter, Anschrift, Flächen und alle Beträge aus dem Angebot
//    (Grundmiete, Vorauszahlungen, Kaution) stehen nie darin; `nurBedingungen` leert sie vor dem Speichern. Auch die Personen bei Einzug nicht:
//    Die Bedingungen gelten für jeden Interessenten der Neuvermietung, die Personenzahl steht an ihm (Erwachsene und Kinder).
// 2. „Beginn“ und Konto leer = wie im Angebot („frei ab“) bzw. wie an der Einheit hinterlegt. Sie werden nur gespeichert, wenn sie davon abweichen;
//    ein Ersatzwert ist keine Wahl.
// 3. Heizung: Ob Heizkosten getrennt vorausgezahlt werden, sagt das Angebot. Nur „Mieter zahlt direkt“ kommt aus den Bedingungen.
//    Grenzen der Kleinreparaturen werden nur mit eingeschalteter Klausel gespeichert, sonst gilt weiter der Vorschlag zur jeweiligen Miete.
//    Strom aus einer Anlage des Hauses: gespeichert werden Schalter und Bezeichnung. Der Betrag des Angebots (`stromCent`) kommt beim Einschalten in
//    die Vorauszahlung auf Betriebskosten (`schalteStrom`).
// 4. Der tatsächliche Mietbeginn eines Mietverhältnisses geht vor (`beginnFest`).
// 5. Aus dem letzten Vertrag der Einheit (`ausLetztemVertrag`) kommt nur, was an der Einheit hängt. Zustand und Schönheitsreparaturen, Mietzeit,
//    Mietpreisbremse, Mieterhöhung, Konto, Anlagen und Sondervereinbarungen gehören zum alten Vertrag und beginnen neu.
//    Sind an der Einheit Schlüssel gepflegt, gehen sie denen des letzten Vertrags vor (der Dienst setzt sie danach).

import { leereAngaben, leseAngaben, type Angaben } from "./angaben";
import { schalteStrom } from "./strom";

/** Pfade der Bedingungen mit Bezeichnung für die Hinweise */
export const BEDINGUNGEN = [
  { pfad: "mietzeit.beginn", text: "Mietbeginn" },
  { pfad: "mietzeit.art", text: "Dauer" },
  { pfad: "mietzeit.verzicht", text: "Kündigungsverzicht" },
  { pfad: "mietzeit.verzichtBis", text: "Ende des Kündigungsverzichts" },
  { pfad: "mietzeit.ende", text: "Mietende" },
  { pfad: "mietzeit.grund", text: "Befristungsgrund" },
  { pfad: "mietzeit.grundText", text: "Beschreibung des Befristungsgrunds" },
  { pfad: "mietsache.raeume", text: "mitvermietete Räume" },
  { pfad: "mietsache.raeumeText", text: "nähere Angaben zu den Räumen" },
  { pfad: "mietsache.schluessel", text: "Schlüssel" },
  { pfad: "haus.grundstueck", text: "Grundstück" },
  { pfad: "haus.grundstueckText", text: "Teil des Grundstücks" },
  { pfad: "haus.garten", text: "Gartenpflege" },
  { pfad: "haus.gartenText", text: "Umfang der Gartenpflege" },
  { pfad: "haus.wege", text: "Reinigung und Winterdienst" },
  { pfad: "haus.wartung", text: "Schornsteinfeger und Wartung" },
  { pfad: "miete.bremse", text: "Mietpreisbremse" },
  { pfad: "miete.vormiete", text: "Vormiete" },
  { pfad: "miete.ausnahme", text: "Ausnahme von der Mietpreisbremse" },
  { pfad: "miete.bremseText", text: "Ergänzung zur Mietpreisbremse" },
  { pfad: "miete.erhoehung", text: "Mieterhöhung" },
  { pfad: "miete.staffeln", text: "Staffeln" },
  { pfad: "betriebskosten.art", text: "Vorauszahlung oder Pauschale" },
  { pfad: "betriebskosten.heizung", text: "Heizung und Warmwasser" },
  { pfad: "betriebskosten.sonstige", text: "sonstige Betriebskosten" },
  { pfad: "betriebskosten.schluessel", text: "Umlageschlüssel" },
  { pfad: "betriebskosten.jeKostenart", text: "Umlageschlüssel je Kostenart" },
  { pfad: "betriebskosten.neueKosten", text: "neu entstehende Betriebskosten" },
  { pfad: "strom.aktiv", text: "Strom aus einer Anlage des Hauses" },
  { pfad: "strom.anlage", text: "Bezeichnung der Stromanlage" },
  { pfad: "zahlung.iban", text: "IBAN" },
  { pfad: "zahlung.inhaber", text: "Kontoinhaber" },
  { pfad: "zahlung.bank", text: "Bank" },
  { pfad: "zahlung.lastschrift", text: "Lastschrift" },
  { pfad: "kaution.art", text: "Art der Kaution" },
  { pfad: "zustand.art", text: "Zustand bei Übergabe" },
  { pfad: "zustand.beschreibung", text: "Beschreibung des Zustands" },
  { pfad: "zustand.protokoll", text: "Übergabeprotokoll" },
  { pfad: "schoenheitsreparaturen", text: "Schönheitsreparaturen" },
  { pfad: "kleinreparaturen.aktiv", text: "Kleinreparaturen" },
  { pfad: "kleinreparaturen.einzel", text: "Grenze je Reparatur" },
  { pfad: "kleinreparaturen.jahr", text: "Jahresgrenze der Kleinreparaturen" },
  { pfad: "anlagen.hausordnung", text: "Hausordnung" },
  { pfad: "anlagen.energieausweis", text: "Energieausweis" },
  { pfad: "anlagen.energieausweisDatum", text: "Datum des Energieausweises" },
  { pfad: "anlagen.datenschutz", text: "Datenschutzhinweise" },
  { pfad: "anlagen.weitere", text: "weitere Anlagen" },
  { pfad: "sondervereinbarungen", text: "Sondervereinbarungen" },
] as const;

const KONTO = ["zahlung.iban", "zahlung.inhaber", "zahlung.bank"];

const lies = (a: Angaben, pfad: string): unknown => pfad.split(".").reduce<unknown>((o, teil) => (o as Record<string, unknown>)[teil], a);
function setze(a: Angaben, pfad: string, wert: unknown): void {
  const teile = pfad.split(".");
  const ziel = teile.slice(0, -1).reduce<Record<string, unknown>>((o, teil) => o[teil] as Record<string, unknown>, a as unknown as Record<string, unknown>);
  ziel[teile.at(-1)!] = structuredClone(wert);
}
const gleich = (a: unknown, b: unknown) => (typeof a === "string" && typeof b === "string" ? a.trim() === b.trim() : JSON.stringify(a) === JSON.stringify(b));
const iban = (s: string) => s.replace(/\s/g, "").toUpperCase();

/** Was gespeichert wird (Regeln 1–3). `vorbelegt`: die Vorbelegung ohne Bedingungen, gegen die Beginn und Konto verglichen werden. */
export function nurBedingungen(a: Angaben, vorbelegt: Angaben): Angaben {
  const aus = leereAngaben();
  for (const { pfad } of BEDINGUNGEN) setze(aus, pfad, lies(a, pfad));
  if (gleich(a.mietzeit.beginn, vorbelegt.mietzeit.beginn)) aus.mietzeit.beginn = "";
  if (KONTO.every((p) => gleich(lies(a, p), lies(vorbelegt, p))) || !iban(a.zahlung.iban)) for (const p of KONTO) setze(aus, p, "");
  if (!a.kleinreparaturen.aktiv) aus.kleinreparaturen = { aktiv: false, einzel: "", jahr: "" };
  if (!a.strom.aktiv) aus.strom.anlage = "";
  if (a.betriebskosten.heizung !== "MIETER_DIREKT") aus.betriebskosten.heizung = "IN_BETRIEBSKOSTEN";
  return aus;
}

/** Legt gespeicherte Bedingungen über die Vorbelegung; null = unverändert. */
export function mitBedingungen(vorbelegt: Angaben, bedingungen: Angaben | null, o: { beginnFest?: boolean; stromCent?: number | null } = {}): Angaben {
  const aus = structuredClone(vorbelegt);
  if (!bedingungen) return aus;
  for (const { pfad } of BEDINGUNGEN) {
    const wert = lies(bedingungen, pfad);
    if (pfad === "mietzeit.beginn" && (o.beginnFest || !wert)) continue;
    if (KONTO.includes(pfad) && !iban(bedingungen.zahlung.iban)) continue;
    if (pfad === "betriebskosten.heizung" && wert !== "MIETER_DIREKT") continue;
    if (pfad === "strom.aktiv") continue;
    if (!bedingungen.kleinreparaturen.aktiv && (pfad === "kleinreparaturen.einzel" || pfad === "kleinreparaturen.jahr")) continue;
    setze(aus, pfad, wert);
  }
  return schalteStrom(aus, bedingungen.strom.aktiv, o.stromCent);
}

/** Gespeichertes JSON; null = noch nicht festgelegt */
export function leseBedingungen(json: unknown): Angaben | null {
  return json === null || json === undefined ? null : leseAngaben(json);
}

/** Womit neue Bedingungen beginnen, wenn die App den letzten Vertrag der Einheit erzeugt hat (Regel 5). */
export function ausLetztemVertrag(vorbelegt: Angaben, alt: Angaben, stromCent: number | null = null): Angaben {
  const aus = structuredClone(vorbelegt);
  for (const pfad of ["mietsache.raeume", "mietsache.raeumeText", "mietsache.schluessel", "betriebskosten.art", "betriebskosten.sonstige", "betriebskosten.schluessel", "betriebskosten.jeKostenart", "betriebskosten.neueKosten", "strom.anlage", "zahlung.lastschrift", "kaution.art", "zustand.protokoll", "kleinreparaturen.aktiv", "kleinreparaturen.einzel"]) setze(aus, pfad, lies(alt, pfad));
  if (alt.betriebskosten.heizung === "MIETER_DIREKT") aus.betriebskosten.heizung = "MIETER_DIREKT";
  if (aus.mietsache.art === "HAUS" && alt.mietsache.art === "HAUS") aus.haus = { ...alt.haus, grundstueckFlaeche: aus.haus.grundstueckFlaeche };
  return schalteStrom(aus, alt.strom.aktiv, stromCent);
}

/** Pfade, an denen der Vertrag von den Bedingungen abweicht (`soll` = Vorbelegung mit Bedingungen). */
export function abweichungen(ist: Angaben, soll: Angaben): { pfad: string; text: string }[] {
  return BEDINGUNGEN.filter(({ pfad }) => {
    const a = lies(ist, pfad);
    const b = lies(soll, pfad);
    if (pfad === "zahlung.iban") return iban(a as string) !== iban(b as string);
    // Grenzen der Kleinreparaturen zählen nur, wenn die Klausel gilt.
    if (pfad.startsWith("kleinreparaturen.") && pfad !== "kleinreparaturen.aktiv" && !ist.kleinreparaturen.aktiv) return false;
    if (pfad === "strom.anlage" && !ist.strom.aktiv) return false;
    return !gleich(a, b);
  });
}
