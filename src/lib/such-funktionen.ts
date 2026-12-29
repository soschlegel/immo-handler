// Funktionen der App, die die Suche findet (Paket „suche“): feste, gepflegte Liste mit Suchwörtern. Führt ein Eintrag direkt auf eine
// Seite, steht dort `href`; braucht er erst eine Einheit oder einen Mieter, sagt `wo`, an welcher Stelle er dort steht, und `sprung` nennt
// die Adresse, sobald der Ort bekannt ist („Schlüssel WE 1“). Reine Daten und Funktionen.
//
// Neue Seite oder neues Formular mit eigenem Namen: hier eine Zeile ergänzen. Der Test prüft, dass jedes Ziel auf eine vorhandene Seite,
// einen vorhandenen Reiter bzw. ein vorhandenes Formular zeigt.

import { zeigt, type Ansicht, type AnsichtBereich } from "@/lib/ansicht/bereiche";
import { einheitAbschnittHref, einheitReiterHref } from "@/lib/einheit-reiter";
import { EINSTELLUNGS_BEREICHE, type BereichId } from "@/lib/einstellungen/bereiche";
import { SCHLUESSEL_ANKER } from "@/lib/formular/adresse";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { objektAbschnittHref, objektReiterHref } from "@/lib/objekt-reiter";
import { vergleichsWoerter } from "@/lib/such-rang";
import { VERTRAEGE_TITEL } from "@/lib/vertraege";

/** Der Ort zu einer Einheit, soweit bekannt. */
export interface Sprungort {
  wohnungId: string;
  wohnobjektId: string;
  /** laufendes, sonst künftiges, sonst letztes Mietverhältnis */
  mietverhaeltnisId: string | null;
  /** laufende Neuvermietung */
  neuvermietungId: string | null;
}

export type Braucht = "wohnung" | "mietverhaeltnis" | "neuvermietung" | "wohnobjekt";

interface Gemeinsam {
  id: string;
  titel: string;
  /** weitere Suchwörter; die Wörter des Titels zählen von selbst */
  woerter: string;
  /** ab dieser Rolle (Vorgabe: jede Rolle der Verwaltung) */
  rolle?: "EDITOR" | "ADMIN";
  /** nur in Ansichten, die diesen Bereich zeigen */
  bereich?: AnsichtBereich;
  /** nur ohne eingeschränkte Sicht */
  nurUneingeschraenkt?: boolean;
}

export type SuchFunktion = Gemeinsam & ({ href: string; braucht?: undefined } | { braucht: Braucht; wo: string; /** Liste, in der man den Ort wählt */ auswahl: string; sprung: (o: Sprungort) => string | null });

const wohnung = (wo: string, sprung: (id: string) => string) => ({ braucht: "wohnung" as const, wo, auswahl: "/wohnungen", sprung: (o: Sprungort) => sprung(o.wohnungId) });
const mieter = (wo: string, sprung: (id: string) => string) => ({ braucht: "mietverhaeltnis" as const, wo, auswahl: "/mieter", sprung: (o: Sprungort) => o.mietverhaeltnisId && sprung(o.mietverhaeltnisId) });
const objekt = (wo: string, sprung: (id: string) => string) => ({ braucht: "wohnobjekt" as const, wo, auswahl: "/wohnobjekte", sprung: (o: Sprungort) => sprung(o.wohnobjektId) });

const EINSTELLUNG_WOERTER: Record<BereichId, string> = {
  allgemein: "betreiber vermieter app installieren",
  zugang: "personen benutzer rollen rechte einladen",
  automatik: "gmail ki künstliche intelligenz texterkennung automatisch endpunkt",
  "mieter-adresse": "mieterbereich link adresse domain öffentlich portal",
  schnittstellen: "api key schlüssel mcp assistent claude verbinden rest",
  erinnerungen: "push mitteilungen benachrichtigung ruhezeit hinweise",
  kaufrechner: "vorgaben zinsen kauf nebenkosten",
  steuer: "kilometersatz fahrtkosten kilometer",
  audit: "protokoll änderungen verlauf wer hat",
};

export const SUCH_FUNKTIONEN: readonly SuchFunktion[] = [
  // Ein Eintrag je Zeile. Reihenfolge: bei gleich gutem Treffer steht der frühere vorn.
  // Hinzufügen
  { id: "beleg", titel: "Beleg oder Dokument hochladen", woerter: "rechnung quittung foto fotografieren scannen datei ablegen hinzufügen eingang", rolle: "EDITOR", href: "/eingang?formular=eingang-neu" },
  { id: "mietzahlung", titel: "Mietzahlung erfassen", woerter: "miete bezahlt zahlungseingang eingang überweisung buchen", rolle: "EDITOR", bereich: "mietkonto", ...mieter("am Mieter, Knopf oben oder im Mietkonto", (id) => mvAbschnittHref(id, "mietkonto")) },
  { id: "buchung", titel: "Buchung erfassen", woerter: "ausgabe einnahme kosten anlegen neu buchen", rolle: "EDITOR", href: "/finanzen?formular=buchung-neu" },
  { id: "aufgabe", titel: "Aufgabe anlegen", woerter: "todo erledigen neu erinnerung", rolle: "EDITOR", href: "/aufgaben?formular=aufgabe-neu" },
  { id: "schaden", titel: "Schaden erfassen", woerter: "mangel reparatur defekt kaputt handwerker melden neu", rolle: "EDITOR", href: "/schaeden?formular=schaden-neu" },
  { id: "zaehlerstand", titel: "Zählerstand eintragen", woerter: "zähler ablesen ablesung strom gas wasser heizung erfassen", rolle: "EDITOR", ...wohnung("an der Einheit, Zähler", (id) => einheitAbschnittHref(id, "zaehler")) },
  { id: "anfahrt", titel: "Anfahrt erfassen", woerter: "fahrt fahrtkosten kilometer fahrtenbuch", rolle: "EDITOR", bereich: "steuerVermietung", ...wohnung("an der Einheit, Knopf oben", (id) => `/wohnungen/${id}?formular=anfahrt-neu`) },
  { id: "kontakt", titel: "Kontakt anlegen", woerter: "adresse handwerker telefon hausmeister neu adressbuch", rolle: "EDITOR", href: "/kontakte?formular=kontakt-neu" },
  // Wohnung und Haus
  { id: "schluessel", titel: "Schlüssel eintragen", woerter: "schlüsselzahl haustürschlüssel wohnungsschlüssel anzahl briefkasten", rolle: "EDITOR", ...wohnung("an der Einheit, Übersicht", (id) => `/wohnungen/${id}/bearbeiten#${SCHLUESSEL_ANKER}`) },
  { id: "wohnung-bearbeiten", titel: "Wohnung bearbeiten", woerter: "einheit stammdaten wohnfläche zimmer lage ändern größe", rolle: "EDITOR", ...wohnung("an der Einheit, Knopf oben", (id) => `/wohnungen/${id}/bearbeiten`) },
  { id: "wohnung-dokumente", titel: "Dokumente einer Wohnung", woerter: "einheit unterlagen dateien pdf", ...wohnung("an der Einheit, Dokumente & Post", (id) => einheitAbschnittHref(id, "dokumente")) },
  { id: "expose", titel: "Exposé erstellen", woerter: "anzeige inserat fotos vermieten energieausweis", bereich: "expose", ...wohnung("an der Einheit, Exposé", (id) => einheitReiterHref(id, "expose")) },
  { id: "wohnobjekt-neu", titel: "Wohnobjekt anlegen", woerter: "haus objekt gebäude neu hinzufügen", rolle: "EDITOR", nurUneingeschraenkt: true, href: "/wohnobjekte/neu" },
  { id: "hauskosten", titel: "Hauskosten eintragen", woerter: "betriebskosten kosten haus umlegen posten", rolle: "EDITOR", bereich: "nebenkosten", ...objekt("am Wohnobjekt, Geld", (id) => `/wohnobjekte/${id}/hauskosten`) },
  { id: "umlageschluessel", titel: "Umlageschlüssel festlegen", woerter: "verteilerschlüssel verteilung wohnfläche personen kostenart", rolle: "EDITOR", bereich: "mietvertraege", ...objekt("am Wohnobjekt, Geld", (id) => `/wohnobjekte/${id}/umlageschluessel`) },
  { id: "objekt-dokumente", titel: "Dokumente eines Wohnobjekts", woerter: "haus unterlagen teilungserklärung", ...objekt("am Wohnobjekt, Dokumente & Post", (id) => objektReiterHref(id, "dokumente")) },
  { id: "objekt-zaehler", titel: "Zähler am Haus", woerter: "hauptzähler wohnobjekt hauszähler", ...objekt("am Wohnobjekt, Zähler", (id) => objektAbschnittHref(id, "zaehler")) },
  // Mieter und Vermietung
  { id: "mietkonto", titel: "Mietkonto ansehen", woerter: "rückstand schulden miete offen saldo zahlungen", bereich: "mietkonto", ...mieter("am Mieter, Geld", (id) => mvAbschnittHref(id, "mietkonto")) },
  { id: "rueckstaende", titel: "Mieter mit Rückstand", woerter: "mietrückstand schulden offene mieten mahnen", bereich: "mietkonto", href: "/mieter?konto=rueckstand" },
  { id: "mahnung", titel: "Mahnung schreiben", woerter: "mahnen zahlungserinnerung mahnschreiben verzug", rolle: "EDITOR", bereich: "mietkonto", ...mieter("am Mieter, Geld", (id) => mvAbschnittHref(id, "mahnungen")) },
  { id: "mietvertrag", titel: "Mietvertrag erstellen", woerter: "vertrag pdf entwurf unterschrift unterschrieben", bereich: "mietvertraege", ...mieter("am Mieter, Vertrag", (id) => mvAbschnittHref(id, "mietvertrag")) },
  { id: "vertragsbedingungen", titel: "Vertragsbedingungen", woerter: "bedingungen mietvertrag klauseln vereinbarungen vertragsentwurf", rolle: "EDITOR", bereich: "interessenten", braucht: "neuvermietung", wo: "an der laufenden Neuvermietung der Einheit", auswahl: "/interessenten", sprung: (o) => o.neuvermietungId && `/neuvermietungen/${o.neuvermietungId}/bedingungen` },
  { id: "bescheid", titel: "Bescheid hochladen", woerter: "jobcenter sozialamt amt öffentliche stelle zahlt kostenübernahme bürgergeld", rolle: "EDITOR", bereich: "interessenten", braucht: "neuvermietung", wo: "am Interessenten der Neuvermietung", auswahl: "/interessenten", sprung: (o) => o.neuvermietungId && `/neuvermietungen/${o.neuvermietungId}` },
  { id: "neuvermietung", titel: "Neuvermietung beginnen", woerter: "vermieten interessent nachmieter leerstand angebot", bereich: "interessenten", ...wohnung("an der Einheit, Vermietung", (id) => einheitReiterHref(id, "vermietung")) },
  { id: "interessenten", titel: "Interessenten", woerter: "bewerber selbstauskunft besichtigung mietangebot neuvermietungen", bereich: "interessenten", href: "/interessenten" },
  { id: "einladungslinks", titel: "Offene Links", woerter: "einladungslink interessent selbstauskunft", bereich: "interessenten", href: "/interessenten/links" },
  { id: "kaution", titel: "Kaution", woerter: "mietsicherheit kaution abrechnen rückzahlung einbehalt", bereich: "mietverhaeltnisse", ...mieter("am Mieter, Geld", (id) => mvAbschnittHref(id, "kaution")) },
  { id: "mieterhoehung", titel: "Mieterhöhung", woerter: "miete erhöhen anpassen index staffel vergleichsmiete", rolle: "EDITOR", bereich: "mietanpassung", ...mieter("am Mieter, Geld", (id) => mvAbschnittHref(id, "mietanpassung")) },
  { id: "kuendigung", titel: "Kündigung und Auszug", woerter: "kündigen auszug mietende aufhebungsvertrag frist", bereich: "mietverhaeltnisse", ...mieter("am Mieter, Vertrag", (id) => mvAbschnittHref(id, "kuendigung")) },
  { id: "uebergabe", titel: "Übergabeprotokoll", woerter: "übergabe einzug auszug wohnungsübergabe protokoll", bereich: "uebergaben", ...mieter("am Mieter, Vertrag", (id) => mvAbschnittHref(id, "uebergaben")) },
  { id: "wohnungsgeber", titel: "Wohnungsgeberbestätigung", woerter: "meldebescheinigung einzugsbestätigung ummeldung", bereich: "mietverhaeltnisse", ...mieter("am Mieter, Vertrag", (id) => mvAbschnittHref(id, "wohnungsgeber")) },
  { id: "mieter-dokumente", titel: "Dokumente und Post eines Mieters", woerter: "e-mails briefe schreiben gesendet", bereich: "mietverhaeltnisse", ...mieter("am Mieter, Dokumente & Post", (id) => mvAbschnittHref(id, "dokumente")) },
  // Geld
  { id: "kontoabgleich", titel: "Kontoabgleich", woerter: "prüfliste umsätze bank zuordnen", href: "/kontoabgleich" },
  { id: "kontoauszug", titel: "Kontoauszug einlesen", woerter: "csv bank hochladen import umsätze", rolle: "EDITOR", href: "/kontoabgleich" },
  { id: "nebenkosten-neu", titel: "Nebenkostenabrechnung erstellen", woerter: "betriebskostenabrechnung betriebskosten heizkosten abrechnen anlegen", rolle: "EDITOR", bereich: "nebenkosten", braucht: "wohnung", wo: "an der Einheit, Geld", auswahl: "/abrechnungen/neu", sprung: (o) => `/abrechnungen/neu?wohnung=${o.wohnungId}` },
  { id: "abrechnungen", titel: "Abrechnungen", woerter: "nebenkosten hausgeld hausgeldabrechnung übersicht", href: "/abrechnungen" },
  { id: "darlehen", titel: "Darlehen", woerter: "kredit zinsen tilgung finanzierung bank rate", href: "/finanzen?reiter=darlehen" },
  { id: "grundsteuer", titel: "Grundsteuer", woerter: "grundsteuerbescheid bescheid gemeinde", href: "/finanzen?reiter=grundsteuer" },
  { id: "auswertungen", titel: "Auswertungen", woerter: "überschuss rendite mietrendite leerstand statistik grafik diagramm reporting einnahmen gewinn bank", href: "/auswertungen", bereich: "steuerVermietung" },
  { id: "auswertung-ausgaben", titel: "Ausgaben nach Kategorie", woerter: "kosten auswertung kategorien größte posten umlagefähig", href: "/auswertungen?reiter=ausgaben", bereich: "steuerVermietung" },
  { id: "auswertung-vermoegen", titel: "Darlehen und Vermögen", woerter: "restschuld eigenkapital zinsen tilgung zinsbindung auswertung", href: "/auswertungen?reiter=darlehen" },
  { id: "steuer-report", titel: "Steuer-Report", woerter: "steuererklärung anlage v werbungskosten finanzamt steuerberater abschreibung", href: "/finanzen?reiter=report" },
  { id: "jahresmappe", titel: "Jahresmappe", woerter: "belege sammlung steuerberater export zip fehlende", href: "/belege" },
  // Vorgänge und Post
  { id: "was-steht-an", titel: "Was steht an", woerter: "hinweise erinnerungen fristen termine glocke fällig", href: "/was-steht-an" },
  { id: "versorger", titel: VERTRAEGE_TITEL, woerter: "verträge versicherung strom gas internet vertrag kündigungsfrist anbieter", href: "/vertraege" },
  { id: "postfach", titel: "Postfach", woerter: "e-mails mails post nachrichten empfangen", href: "/postfach" },
  { id: "gesendet", titel: "Gesendete E-Mails", woerter: "versand verschickt entwurf post", href: "/postfach/gesendet" },
  { id: "alle-dokumente", titel: "Alle Dokumente", woerter: "dokumente unterlagen dateien liste pdf ablage archiv belege verträge finden", href: "/dokumente" },
  { id: "eingang", titel: "Eingang", woerter: "zuordnen geteilte dateien post dokumente ablage", rolle: "EDITOR", href: "/eingang" },
  { id: "postregeln", titel: "Regeln für E-Mails", woerter: "zuordnung absender automatisch filter", nurUneingeschraenkt: true, href: "/postfach/regeln" },
  // Übriges
  { id: "eigentuemer", titel: "Eigentümer", woerter: "vermieter unterschriftsbild versandweg steuernummer iban bankverbindung", href: "/eigentuemer" },
  { id: "hausverwaltungen", titel: "Hausverwaltungen", woerter: "weg verwalter hausgeld", href: "/hausverwaltungen" },
  { id: "kaufkandidaten", titel: "Kaufkandidaten", woerter: "kaufen kaufrechner immobilie rendite finanzierung besichtigung", href: "/kaufkandidaten" },
  { id: "einrichten", titel: "Einrichten", woerter: "was fehlt erste schritte angaben vervollständigen", href: "/einrichten" },
  { id: "konto", titel: "Mein Konto", woerter: "ansicht zweiter faktor passwort sitzungen profil abmelden", href: "/konto" },
  { id: "person-einladen", titel: "Person einladen", woerter: "benutzer zugang freigeben rechte rolle", rolle: "ADMIN", href: "/einstellungen/zugang/einladen" },
  { id: "wissen", titel: "Wissen", woerter: "mietrecht recht gesetz artikel nachlesen notizen", bereich: "wissen", href: "/wissen" },
  { id: "hilfe", titel: "Hilfe", woerter: "anleitung erklärung wie geht handbuch", href: "/hilfe" },
  ...EINSTELLUNGS_BEREICHE.map((b): SuchFunktion => ({ id: `einstellungen-${b.id}`, titel: `Einstellungen: ${b.titel}`, woerter: EINSTELLUNG_WOERTER[b.id], rolle: b.nurVerwalten ? "ADMIN" : undefined, href: b.href })),
];

/** Wer sucht: Rolle, Ansicht und ob die Sicht eingeschränkt ist. */
export interface FunktionsSicht {
  schreiben: boolean;
  verwalten: boolean;
  eingeschraenkt: boolean;
  ansicht: Ansicht;
}

export function darfFunktion(f: SuchFunktion, s: FunktionsSicht): boolean {
  if (f.rolle === "ADMIN" && !s.verwalten) return false;
  if (f.rolle === "EDITOR" && !s.schreiben) return false;
  if (f.nurUneingeschraenkt && s.eingeschraenkt) return false;
  return !f.bereich || zeigt(s.ansicht, f.bereich);
}

/** Wörter ohne Aussage in einer Frage wie „Wo trage ich die Schlüssel für WE 1 ein?“ */
const FUELLWOERTER = new Set("wo wie ist sind ich man der die das den dem des ein eine einen einer für fuer von vom zu zum zur in im an am auf mit und oder neu neue neuer neues finde trage kann".split(" "));

export interface FunktionsTreffer {
  funktion: SuchFunktion;
  /** Wörter der Eingabe, die nicht zur Funktion gehören: vielleicht der Ort („WE 1“) */
  rest: string;
  punkte: number;
  /** jedes Wort trifft den Anfang eines Suchworts */
  genau: boolean;
}

/** Punkte eines Worts: Anfang eines Titelworts 4 (ganz 5), Suchwort 3, längeres Wort mitten im Titel- bzw. Suchwort 2 bzw. 1, sonst 0. */
function punkteFuerWort(wort: string, titel: readonly string[], woerter: readonly string[]): number {
  if (titel.includes(wort)) return 5;
  if (wort.length < 3) return 0;
  // „Schlüssels“, „Bescheide“: Endung darf überstehen
  const beginnt = (w: string) => w.startsWith(wort) || (w.length >= 5 && wort.startsWith(w) && wort.length - w.length <= 2);
  if (titel.some(beginnt)) return 4;
  if (woerter.some(beginnt)) return 3;
  if (wort.length < 5) return 0;
  return titel.some((w) => w.includes(wort)) ? 2 : woerter.some((w) => w.includes(wort)) ? 1 : 0;
}

/**
 * Funktionen zur Eingabe, beste zuerst. Übrige Wörter sind nur erlaubt, wenn die Funktion einen Ort braucht; sie kommen als `rest`
 * zurück, damit der Dienst damit eine Einheit oder einen Mieter sucht.
 */
export function findeFunktionen(eingabe: string, sicht: FunktionsSicht, anzahl: number, liste: readonly SuchFunktion[] = SUCH_FUNKTIONEN): FunktionsTreffer[] {
  const alle = vergleichsWoerter(eingabe);
  const gefragt = alle.filter((w) => !FUELLWOERTER.has(w));
  const roh = new Map(eingabe.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => [vergleichsWoerter(w).join(" "), w]));
  if (gefragt.length === 0) return [];
  return liste
    .filter((f) => darfFunktion(f, sicht))
    .map((f, platz) => {
      const titel = vergleichsWoerter(f.titel);
      const woerter = vergleichsWoerter(f.woerter);
      const je = gefragt.map((w) => ({ w, punkte: punkteFuerWort(w, titel, woerter) }));
      const rest = je.filter((x) => x.punkte === 0).map((x) => x.w);
      const summe = je.reduce((n, x) => n + x.punkte, 0);
      return { funktion: f, platz, rest: rest.map((w) => roh.get(w) ?? w).join(" "), punkte: summe - rest.length, genau: rest.length === 0 && je.every((x) => x.punkte >= 3) };
    })
    .filter((t) => t.punkte > 0 && (t.rest === "" || t.funktion.braucht !== undefined))
    .sort((a, b) => b.punkte - a.punkte || a.platz - b.platz)
    .slice(0, anzahl)
    .map(({ funktion, rest, punkte, genau }) => ({ funktion, rest, punkte, genau }));
}
