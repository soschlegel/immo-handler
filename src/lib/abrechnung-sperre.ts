// Feste Abrechnungen (Paket „sperre2“, Entscheidung des Eigentümers vom 23.12.2026: „versendete Abrechnung ist fest“).
// Eine Stelle für alle Wege: Web-Aktionen, REST, MCP, geführter Weg, Übernahmen (Kosten, Grundsteuer, KI-Vorschlag),
// Hauskosten und Oberfläche. Reine Funktionen; die Datenbank-Seite steht in `src/server/dienste/abrechnung-fest.ts`.
//
// Regeln:
// 1. Fest ist eine NEBENKOSTEN-Abrechnung im Status „versendet“ oder „erledigt“ (dieselbe Bedingung, unter der sie ihre
//    Buchungen bindet, `buchung-sperre.ts`): Der Mieter hat sie, und ihr Ergebnis steht im Mietkonto.
//    HAUSGELD-Abrechnungen sind nie fest, gleich in welchem Status: Sie kommen von der Hausverwaltung und gehen an
//    niemanden, ihr Ergebnis steht in keinem Mietkonto, und „erhalten“ ist gerade der Zustand, in dem man die Beträge
//    überträgt und berichtigt. Nur löschen lässt sich eine Hausgeld-Abrechnung nicht, solange sie Grundlage einer festen
//    Nebenkostenabrechnung ist (sonst verlöre diese ihre Grundlage).
// 2. Fest sind alle Angaben, aus denen das Schreiben an den Mieter besteht (`ABRECHNUNG_FELDER`, `fest: true`), und das
//    Löschen. Frei bleiben Status, Notiz, Versanddatum und Fälligkeit, Dokumente, E-Mails, die Freigabe für Mieter und die
//    neue Vorauszahlung als Mietstufe (sie ändert das Mietverhältnis, nicht die Abrechnung).
// 3. Hauskosten (geändert im Paket „sperre3“, Entscheidung des Eigentümers: „neue Posten erlauben“): Stammt ein Posten
//    einer festen Abrechnung aus ihnen, sind Jahr und Zeitraum fest, und das Löschen der ganzen Hauskosten ist gesperrt.
//    Je Posten: Fest (Betrag, Schlüssel, Kostenart, beteiligte Einheiten, Herkunft … und Löschen) ist nur ein Posten, aus
//    dem ein Posten einer festen Abrechnung stammt; seine Reihenfolge ist frei. Neue Posten und Posten, die in keiner
//    festen Abrechnung stecken, lassen sich anlegen, ändern und löschen. Sie gehen nur noch in Abrechnungen ein, die nicht
//    fest sind; die feste bleibt, wie sie ist. Verteilt wird weiter über ALLE beteiligten Einheiten (`nebenkosten/haus.ts`
//    kennt den Status der Abrechnungen nicht): Der Anteil des schon abgerechneten Mieters bleibt beim Vermieter.
//    Beispiel: EG und OG je 80 m², Abrechnung EG versendet, danach Winterdienst 100,00 € nach Wohnfläche ergänzt → OG
//    trägt 50,00 €, die 50,00 € des EG trägt der Vermieter; die Abrechnung EG bleibt unverändert („weicht ab“).
//    Beteiligung (Paket „kaution2“, Entscheidung des Eigentümers: „Ausnehmen sperren“): Eine Einheit, für die im Jahr der
//    Hauskosten eine feste Abrechnung besteht, bleibt an neuen Posten beteiligt und lässt sich bei geänderten nicht
//    ausnehmen – sonst trügen die übrigen Mieter ihren Anteil mit. Wohnungen/Häuser und Stellplätze werden getrennt
//    betrachtet: Ein Posten nur für Stellplätze (z. B. Grundsteuer der Garage) nimmt keine Wohnung aus. War die Einheit bei
//    einem vorhandenen Posten schon bisher ausgenommen, bleibt das so.
//    Ausnahme (Paket „nacharbeit3“, Entscheidung des Eigentümers: „ja, mit Begründung“): Betrifft der Posten die Einheit
//    wirklich nicht, lässt sie sich mit einer Begründung ausnehmen (`ausnahmeBegruendung`, 10 bis 300 Zeichen). Beim
//    Schlüssel „direkt“ gilt ein Betrag unter 1,00 € (auch 0 € oder kein Betrag) für die Einheit als Ausnehmen. Eine
//    gespeicherte Begründung lässt sich ändern, aber nicht löschen, solange die Einheit ausgenommen ist; nimmt der Posten
//    keine Einheit mehr aus, entfällt sie.
//    Bagatellgrenze (Paket „kuendigung“, `BAGATELLE_CENT`): Sonst ließe sich die Begründung mit 0,01 € umgehen. Bewusst fest
//    und nicht „weniger als der Anteil nach Wohnfläche“: Bei „direkt“ stehen gemessene Beträge (z. B. Heizkosten laut
//    Messdienst), die ganz normal unter dem Flächenanteil liegen – die Regel verlangte dann ständig Begründungen. Gutschriften
//    zählen nach ihrem Betrag ohne Vorzeichen.
//    Beispiel: 100,00 € direkt, EG (schon abgerechnet) 0,50 €, OG 99,50 € → Begründung nötig; EG 1,00 € → nicht.
//    Beispiel: Aufzug 100,00 € nur für OG und DG, Begründung „Aufzug nur für OG und DG“ → OG 66,67 €, DG 33,33 €.
//    Beispiel: EG, OG je 80 m² und DG 40 m², Abrechnung EG versendet, Winterdienst 100,00 €: mit EG trägt OG 40,00 €; ohne
//    EG wären es 66,67 € – abgelehnt.
// 4. Weg zum Ändern: „Status ändern“ auf „Entwurf“ (oder „erhalten“). Versandtag und Fälligkeit entfallen, das Ergebnis
//    steht nicht mehr im Mietkonto, der Mieter sieht die Abrechnung nicht mehr – bis sie wieder versendet ist.
// 5. Erfasste Grundsteuer (Paket „sperre3“): Jahr und Jahresbetrag einer Einheit sind fest und das Löschen ist gesperrt,
//    solange ein Posten einer festen Abrechnung aus ihr stammt (`Abrechnungsposten.grundsteuerId`). Frei bleiben
//    Aktenzeichen und Notiz. Weg wie Regel 4.

import { BINDENDE_STATUS } from "./buchung-sperre";

/** Regel 1. */
export function istFesteAbrechnung(a: { art: string; status: string }): boolean {
  return a.art === "NEBENKOSTEN" && (BINDENDE_STATUS as readonly string[]).includes(a.status);
}

/** Regel 2: alle Angaben einer Abrechnung, mit Bezeichnung für die Meldung. */
export const ABRECHNUNG_FELDER = {
  art: { name: "Art", fest: true },
  jahr: { name: "Jahr", fest: true },
  zeitraumVon: { name: "Beginn des Zeitraums", fest: true },
  zeitraumBis: { name: "Ende des Zeitraums", fest: true },
  mietverhaeltnisId: { name: "Mietverhältnis", fest: true },
  grundlageId: { name: "Grundlage", fest: true },
  gesamtCent: { name: "Gesamtkosten", fest: true },
  umlagefaehigCent: { name: "umlagefähige Kosten", fest: true },
  nichtUmlagefaehigCent: { name: "nicht umlagefähige Kosten", fest: true },
  vorauszahlungenCent: { name: "Vorauszahlungen", fest: true },
  vorauszahlungGrundlage: { name: "Grundlage der Vorauszahlungen", fest: true },
  personen: { name: "Personenzahl", fest: true },
  ergebnisCent: { name: "Ergebnis", fest: true },
  messdienst: { name: "Messdienst", fest: true },
  co2KostenCent: { name: "CO2-Kosten", fest: true },
  co2AnteilVermieterProzent: { name: "CO2-Anteil des Vermieters (Prozent)", fest: true },
  co2AnteilVermieterCent: { name: "CO2-Anteil des Vermieters", fest: true },
  ruecklageZufuehrungCent: { name: "Zuführung zur Rücklage", fest: true },
  ruecklageEntnahmeCent: { name: "Entnahme aus der Rücklage", fest: true },
  ruecklageStandCent: { name: "Stand der Rücklage", fest: true },
  posten: { name: "Posten", fest: true },
  status: { name: "Status", fest: false },
  notiz: { name: "Notiz", fest: false },
  versendetAm: { name: "Versanddatum", fest: false },
  ergebnisFaelligAm: { name: "Fälligkeit", fest: false },
  dokumente: { name: "Dokumente", fest: false },
} as const;
export type AbrechnungFeld = keyof typeof ABRECHNUNG_FELDER;

/** Regel 2: Lässt sich das Feld bei dieser Abrechnung nicht ändern? */
export function istFeldFest(feld: AbrechnungFeld, a: { art: string; status: string }): boolean {
  return ABRECHNUNG_FELDER[feld].fest && istFesteAbrechnung(a);
}

export type FeldWert = string | number | Date | null | undefined;
const roh = (w: FeldWert) => (w instanceof Date ? w.getTime() : (w ?? null));

/** Welche festen Felder ändert die Eingabe (Bezeichnungen, leer = keins)? `undefined` in `neu` = nicht angegeben, bleibt. */
export function geaenderteFesteFelder(
  a: { art: string; status: string },
  alt: Partial<Record<AbrechnungFeld, FeldWert>>,
  neu: Partial<Record<AbrechnungFeld, FeldWert>>,
): string[] {
  return (Object.keys(ABRECHNUNG_FELDER) as AbrechnungFeld[])
    .filter((f) => neu[f] !== undefined && istFeldFest(f, a) && roh(alt[f]) !== roh(neu[f]))
    .map((f) => ABRECHNUNG_FELDER[f].name);
}

const zustand = (status: string) => (status === "ERLEDIGT" ? "erledigt" : "versendet");

/** Grund und Weg, Regel 4 (`was`: „Ändern“ bzw. „Löschen“). */
export function festMeldung(status: string, was: "Ändern" | "Löschen" = "Ändern"): string {
  return `Die Abrechnung ist ${zustand(status)}. Zum ${was} zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.`;
}

/** Meldung mit den betroffenen Feldern. */
export function festeFelderMeldung(felder: readonly string[], meldung: string): string {
  return `Nicht mehr änderbar: ${felder.join(", ")}. ${meldung}`;
}

export interface FesteAbrechnung {
  jahr: number;
  status: string;
  /** Mieter (nur im Bereich), sonst null */
  fuer: string | null;
}

/** „die versendete Nebenkostenabrechnung 2025 für Erika Muster“ bzw. „3 versendete … (für …)“ */
function aufzaehlung(abrechnungen: readonly FesteAbrechnung[]): string {
  if (abrechnungen.length === 1) {
    const [a] = abrechnungen;
    return `die ${zustand(a.status)}e Nebenkostenabrechnung ${a.jahr}${a.fuer ? ` für ${a.fuer}` : ""}`;
  }
  const namen = abrechnungen.map((a) => a.fuer).filter(Boolean);
  return `${abrechnungen.length} versendete bzw. erledigte Nebenkostenabrechnungen${namen.length > 0 ? ` (für ${namen.join("; ")})` : ""}`;
}

const beruht = (abrechnungen: readonly FesteAbrechnung[]) => `${abrechnungen.length > 1 ? "beruhen" : "beruht"} ${aufzaehlung(abrechnungen)}`;

/** Weg nach Regel 4 für Quellen (Hauskosten, Grundsteuer): zurückgesetzt wird an der Abrechnung, nicht hier. */
function wegDort(was: string, abrechnungen: readonly FesteAbrechnung[]): string {
  const viele = abrechnungen.length > 1;
  return `Zum ${was} dort zuerst „Status ändern“ auf Entwurf – ${viele ? "die Ergebnisse verschwinden" : "das Ergebnis verschwindet"} dann aus dem Mietkonto, bis ${viele ? "sie wieder versendet sind" : "sie wieder versendet ist"}.`;
}

/** Regel 3: Grund und Weg für Jahr, Zeitraum und Löschen der ganzen Hauskosten. */
export function hauskostenMeldung(jahr: number, abrechnungen: readonly FesteAbrechnung[]): string {
  return (
    `Auf den Hauskosten ${jahr} ${beruht(abrechnungen)}: Jahr, Zeitraum und die schon abgerechneten Posten sind fest, und die Hauskosten lassen sich nicht löschen; neue Posten lassen sich ergänzen. ` +
    wegDort("Ändern", abrechnungen)
  );
}

/** Regel 3: Grund und Weg für einen einzelnen festen Posten der Hauskosten. */
export function hauspostenMeldung(bezeichnung: string, abrechnungen: readonly FesteAbrechnung[]): string {
  return `Der Posten „${bezeichnung}“ steht fest: Auf ihm ${beruht(abrechnungen)}. ${wegDort("Ändern oder Entfernen", abrechnungen)}`;
}

/** Regel 5: Grund und Weg bei einer festen Grundsteuer. */
export function grundsteuerMeldung(jahr: number, abrechnungen: readonly FesteAbrechnung[]): string {
  return `Die Grundsteuer ${jahr} steht fest: Auf ihr ${beruht(abrechnungen)}. ${wegDort("Ändern oder Löschen", abrechnungen)}`;
}

/** Regel 3: Was ein neuer oder geänderter Posten bewirkt, wenn Abrechnungen des Hauses schon fest sind (keine = null). */
export function nachtragHinweis(abrechnungen: readonly FesteAbrechnung[]): string | null {
  if (abrechnungen.length === 0) return null;
  const viele = abrechnungen.length > 1;
  const alleNamen = abrechnungen.every((a) => a.fuer);
  const namen = abrechnungen.map((a) => a.fuer).join("; ");
  const wer = viele
    ? `Die Abrechnungen für ${alleNamen ? namen : `${abrechnungen.length} Mieter`} sind schon versendet.`
    : `Die Abrechnung für ${alleNamen ? namen : "einen Mieter"} ist schon ${zustand(abrechnungen[0].status)}.`;
  const anteil = alleNamen ? `der Anteil von ${namen}` : viele ? "der Anteil dieser Mieter" : "der Anteil dieses Mieters";
  return `${wer} Ein neuer oder geänderter Posten wird ${viele ? "ihnen" : "ihr"} nicht mehr zugerechnet; die übrigen Mieter tragen nur ihren eigenen Anteil, ${anteil} bleibt beim Vermieter.`;
}

/** Regel 3 (Beteiligung): Einheit des Hauses; `feste` = feste Abrechnungen dieser Einheit im Jahr der Hauskosten. */
export interface BeteiligungsEinheit {
  id: string;
  bezeichnung: string;
  art: string;
  feste: readonly FesteAbrechnung[];
}

type EinheitMitArt = Pick<BeteiligungsEinheit, "id" | "art">;

/** Wer einen Posten trägt: gewählte Einheiten (leer = alle Wohnungen und Häuser), bei „direkt“ dazu die Cent je Einheit. */
export interface PostenBeteiligung {
  einheitIds: readonly string[];
  /** nur Schlüssel „direkt“, sonst null */
  einzelbetraege: Readonly<Record<string, number>> | null;
}

/** Wer den Posten trägt (Regel 3, Beteiligung); Beträge je Einheit zählen nur beim Schlüssel „direkt“. */
export function postenBeteiligung(p: { umlageschluessel: string; einheitIds: string[]; einzelbetraege?: unknown }): PostenBeteiligung {
  return { einheitIds: p.einheitIds, einzelbetraege: p.umlageschluessel === "DIREKT" ? ((p.einzelbetraege as Record<string, number> | null | undefined) ?? {}) : null };
}

const istStellplatz = (e: Pick<BeteiligungsEinheit, "art">) => e.art === "STELLPLATZ";
/** Beteiligt nach der Auswahl eines Postens (leer = alle Wohnungen und Häuser, wie `beteiligte` in nebenkosten/haus.ts). */
const istBeteiligt = (p: PostenBeteiligung, e: EinheitMitArt) => (p.einheitIds.length > 0 ? p.einheitIds.includes(e.id) : !istStellplatz(e));
/** Regel 3 (Beteiligung): Bei „direkt“ trägt eine Einheit erst ab diesem Betrag (Cent) wirklich mit. */
export const BAGATELLE_CENT = 100;
const traegtMit = (p: PostenBeteiligung, e: EinheitMitArt) => istBeteiligt(p, e) && (p.einzelbetraege === null || Math.abs(p.einzelbetraege[e.id] ?? 0) >= BAGATELLE_CENT);

/** Regel 3 (Beteiligung): Einheiten, die nichts (bzw. bei „direkt“ unter 1,00 €) tragen, während eine andere derselben Art den Posten trägt. */
export function ausgenommeneEinheiten<E extends EinheitMitArt>(einheiten: readonly E[], p: PostenBeteiligung): E[] {
  return einheiten.filter((e) => !traegtMit(p, e) && einheiten.some((x) => istStellplatz(x) === istStellplatz(e) && traegtMit(p, x)));
}

/**
 * Regel 3 (Beteiligung): schon abgerechnete Einheiten, die `nachher` neu ausnimmt – nur mit Begründung erlaubt. `vorher`:
 * bisherige Beteiligung, null = neuer Posten oder Posten mit Begründung (sie muss bleiben).
 */
export function ausgenommeneFeste(einheiten: readonly BeteiligungsEinheit[], vorher: PostenBeteiligung | null, nachher: PostenBeteiligung): BeteiligungsEinheit[] {
  const schonBisher = new Set(vorher ? ausgenommeneEinheiten(einheiten, vorher).map((e) => e.id) : []);
  return ausgenommeneEinheiten(einheiten, nachher).filter((e) => e.feste.length > 0 && !schonBisher.has(e.id));
}

export const BEGRUENDUNG_MIN = 10;
export const BEGRUENDUNG_MAX = 300;

/** Regel 3 (Beteiligung): Fehler einer eingetragenen Begründung, sonst null (leer ist kein Formfehler). */
export function begruendungFehler(text: string | null): string | null {
  if (!text) return null;
  if (text.length < BEGRUENDUNG_MIN) return `Bitte etwas genauer begründen (mindestens ${BEGRUENDUNG_MIN} Zeichen), z. B. „Aufzug nur für OG und DG“.`;
  return text.length > BEGRUENDUNG_MAX ? `Höchstens ${BEGRUENDUNG_MAX} Zeichen.` : null;
}

/** Regel 3 (Beteiligung): Grund und Weg, wenn die Begründung fehlt. */
export function beteiligungMeldung(posten: string, e: BeteiligungsEinheit): string {
  return (
    `„${e.bezeichnung}“ lässt sich beim Posten „${posten}“ nicht ausnehmen, denn ${aufzaehlung(e.feste)} ${e.feste.length > 1 ? "bestehen" : "besteht"} schon: Sonst trügen die übrigen Mieter den Anteil mit. ` +
    `Bleibt die Einheit beteiligt, trägt der Vermieter ihn. ${wegDort("Ausnehmen", e.feste)} ` +
    `Betrifft der Posten die Einheit nicht (z. B. „Aufzug nur für OG und DG“), lässt sie sich mit einer Begründung ausnehmen; bei „direkt“ gilt das auch für Beträge unter 1,00 €.`
  );
}

/** Ein Posten der Hauskosten im Vergleich; `werte` ohne die Reihenfolge. */
export interface HauspostenStand {
  id: string | null;
  bezeichnung: string;
  werte: Record<string, unknown>;
}

const alsText = (w: unknown): string => {
  if (w instanceof Date) return String(w.getTime());
  if (Array.isArray(w)) return JSON.stringify([...w].sort());
  if (w && typeof w === "object") return JSON.stringify(Object.entries(w).sort(([a], [b]) => a.localeCompare(b)));
  return String(w ?? "");
};

/** Regel 3: Welche festen Posten (Ids) fehlen in der Eingabe oder ändern sich dort? Neue und freie Posten zählen nicht. */
export function geaenderteFestePosten(feste: ReadonlySet<string>, alt: readonly HauspostenStand[], neu: readonly HauspostenStand[]): HauspostenStand[] {
  return alt.filter((a) => {
    if (!a.id || !feste.has(a.id)) return false;
    const n = neu.find((x) => x.id === a.id);
    return !n || Object.keys(n.werte).some((k) => alsText(a.werte[k]) !== alsText(n.werte[k]));
  });
}

/** Regel 5: Welche festen Angaben der Grundsteuer ändert die Eingabe (Bezeichnungen, leer = keine)? */
export function geaenderteGrundsteuerFelder(alt: { jahr: number; betragCent: number }, neu: { jahr: number; betragCent: number }): string[] {
  return [...(alt.jahr !== neu.jahr ? ["Jahr"] : []), ...(alt.betragCent !== neu.betragCent ? ["Jahresbetrag"] : [])];
}

/** Regel 1, letzter Satz: Hausgeld-Abrechnung als Grundlage einer festen Abrechnung löschen. */
export function grundlageMeldung(abrechnungen: readonly FesteAbrechnung[]): string {
  return `Diese Hausgeld-Abrechnung ist die Grundlage für ${aufzaehlung(abrechnungen)}. Zum Löschen dort zuerst „Status ändern“ auf Entwurf.`;
}
