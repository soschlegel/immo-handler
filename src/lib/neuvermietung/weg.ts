// Neuvermietung als geführter Weg (Paket „gefuehrt“): was erledigt ist, was fehlt und was als Nächstes kommt. Reine Funktion über geladenen Daten
// (src/server/dienste/neuvermietung-weg.ts), Anzeige: src/components/neuvermietung/weg-leiste.tsx. Nichts davon wird gespeichert, und nichts davon
// erlaubt oder verbietet etwas: Was zulässig ist, prüfen die Dienste. „Gesperrt“ heißt nur, dass der Schritt heute ohnehin scheitern würde.
//
// Schritte:
//   1 Angebot            Miete, Nebenkosten samt Aufteilung und Vermieter stehen fest (`wasFehlt`). Exposé nur als Hinweis.
//   2 Interessent        mindestens einer; nur an der Neuvermietung
//   3 Selbstauskunft     freiwillig, über Links; entfällt, wenn jemand ohne Link ausgewählt ist
//   4 Vertragsbedingungen gespeichert und ohne Lücke für den Mietvertrag (`vertragsLuecken`); entfällt beim Stellplatz
//   5 Mietangebot und Bescheid  nur, wenn ein Amt zahlen soll (`amtSchritte`), und nur für Personen, die das sehen dürfen
//   6 Übernahme          gesperrt ohne Interessenten und solange die Einheit ohne Ende belegt ist
//   7 Mietvertrag        nach der Übernahme, bis er unterschrieben ist (`vertragsWeg`); entfällt beim Stellplatz (kein Mustertext)
//   8 Übergabe           nach der Übernahme, bis das Protokoll zum Einzug abgeschlossen ist; entfällt 30 Tage nach Mietbeginn (`protokollPasst`)
//
// „Dran“ ist der erste offene Schritt, der nicht freiwillig ist. Sind Mietvertrag und Übergabe erledigt, gibt es keinen Weg mehr (null).

import { formatiereDatum } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { formularName, formularSeite, mitFormular, SCHLUESSEL_ANKER } from "@/lib/formular/adresse";
import { protokollPasst } from "@/lib/hervorhebung";
import { amtSchritte } from "@/lib/interessenten/amt";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, phaseErlaubt } from "@/lib/interessenten/regeln";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { SCHLUESSEL_FELD, type VertragsLuecke } from "@/lib/mietvertrag/luecken";
import { angebotKurz, wasFehlt, type AngebotWerte, type Fehlend } from "./angebot";
import type { BelegungsHinweis } from "./belegung";
import type { VertragsWeg } from "./vertragsweg";

export type WegSchrittId = "angebot" | "interessenten" | "selbstauskunft" | "bedingungen" | "bescheid" | "uebernahme" | "mietvertrag" | "uebergabe";
export type WegZustand = "erledigt" | "dran" | "offen" | "gesperrt" | "entfaellt";
export type WegSeite = "neuvermietung" | "interessent" | "mietverhaeltnis";

export type WegAktion =
  | { art: "link"; text: string; href: string }
  /** Stand auf „ausgewählt“ und weiter zur Prüfmaske, mit Rückfrage */
  | { art: "auswahl"; text: string; interessentId: string; version: number; name: string; stand: InteressentStand }
  | { art: "vertrag"; text: string; mietverhaeltnisId: string }
  /** Dialog „Als vermietet abschließen“ der Seite der Neuvermietung */
  | { art: "abschluss" };

export interface WegPunkt {
  text: string;
  href: string | null;
}

export interface WegSchritt {
  id: WegSchrittId;
  titel: string;
  zustand: WegZustand;
  /** Platz unter den Schritten, die nicht entfallen */
  nr: number | null;
  freiwillig: boolean;
  /** ein Satz: was erledigt ist, was zu tun ist oder warum es noch nicht geht */
  text: string;
  /** einzelne offene Punkte mit Sprung */
  punkte: WegPunkt[];
  aktion: WegAktion | null;
}

export interface Weg {
  schritte: WegSchritt[];
  /** Schritt, der jetzt dran ist; gibt es keinen, der erste noch offene */
  aktuell: WegSchrittId;
  /** Zahl der Schritte, die nicht entfallen */
  von: number;
}

export interface WegPerson {
  id: string;
  name: string;
  version: number;
  stand: InteressentStand;
  /** Links ab der Selbstauskunft */
  links: { jemals: boolean; gueltig: boolean; eingegangen: boolean; ungeprueft: boolean };
  /** null = ohne Recht auf Angaben zur Prüfung */
  amt: { zahlt: boolean; schreiben: boolean; bescheid: boolean } | null;
}

export interface WegDaten {
  seite: WegSeite;
  heute: Date;
  /** Person darf hier in der Web-Oberfläche ändern; sonst gibt es Stände, aber keine Aktionen und Sprünge */
  bearbeiten: boolean;
  einheit: { id: string; stellplatz: boolean; schluesselGepflegt: boolean };
  neuvermietung: { id: string; offen: boolean; angebot: AngebotWerte & { aufteilungPruefen: boolean }; exposeVorhanden: boolean; vermieterVollstaendig: boolean };
  /** Zahl der offenen Interessenten */
  interessenten: number;
  /** um wen es geht: die Person der Seite bzw. die einzige, die infrage kommt; null = noch niemand oder mehrere */
  person: WegPerson | null;
  /** „Vertrag geschlossen“ von Hand gesetzt, ohne Mietverhältnis; die Neuvermietung läuft noch */
  vertragVonHand: boolean;
  bedingungen: { gespeichert: boolean; luecken: readonly VertragsLuecke[] };
  belegung: BelegungsHinweis | null;
  mietverhaeltnis: { id: string; beginn: Date; ende: Date | null; vertrag: VertragsWeg; luecken: readonly VertragsLuecke[]; protokoll: { id: string; abgeschlossen: boolean } | null } | null;
}

const TITEL: Record<WegSchrittId, string> = {
  angebot: "Angebot",
  interessenten: "Interessent",
  selbstauskunft: "Selbstauskunft",
  bedingungen: "Vertragsbedingungen",
  bescheid: "Mietangebot und Bescheid",
  uebernahme: "Übernahme als Mieter",
  mietvertrag: "Mietvertrag",
  uebergabe: "Übergabe",
};

/** Formulare am Interessenten, die ein Schritt gleich öffnet (`adresse` ihres Dialogs) */
export const MIETANGEBOT_ADRESSE = formularName("mietangebot");
export const BESCHEID_ADRESSE = formularName("bescheid");
/** Anker am Feld der Formulare für Bedingungen und Mietvertrag */
export const FELD_ANKER = "feld-";

const feldHref = (seite: string, feld: string) => `${seite}#${FELD_ANKER}${feld}`;
const link = (text: string, href: string): WegAktion => ({ art: "link", text, href });

interface Bau extends Pick<WegSchritt, "id" | "text"> {
  zustand: Exclude<WegZustand, "dran">;
  freiwillig?: boolean;
  punkte?: WegPunkt[];
  aktion?: WegAktion | null;
}

/** Lücken des Vertrags, die mit dem Angebot zu tun haben; Beginn und Mieter kommen erst mit der Übernahme, der Vermieter hat seinen eigenen Punkt. */
const AM_ANGEBOT = new Set(["kaution.betrag", "betriebskosten.betrag", "betriebskosten.heizBetrag"]);
const SPAETER = /^(mieter|vermieter|weitereVermieter)(\.|$)|^mietzeit\.beginn$|^miete\.grundmiete$/;

function baueAngebot(d: WegDaten): Bau {
  const nv = d.neuvermietung;
  const id = "angebot";
  if (!nv.offen) return { id, zustand: "erledigt", text: angebotKurz(nv.angebot) };
  const angebot = `/neuvermietungen/${nv.id}${mitFormular("", "angebot")}`;
  // Das Exposé zählt nur, solange noch jemand gesucht wird.
  const gesucht = d.person === null || !phaseErlaubt("ANMIETUNG", d.person.stand);
  const fehlt = wasFehlt({ angebot: nv.angebot, vermieterVollstaendig: nv.vermieterVollstaendig, exposeVorhanden: nv.exposeVorhanden || !gesucht });
  const TEXT: Record<Fehlend, WegPunkt> = {
    vermieter: { text: "Name oder Anschrift des Vermieters", href: "/eigentuemer" },
    kaltmiete: { text: "Kaltmiete", href: angebot },
    nebenkosten: { text: "Nebenkosten", href: angebot },
    aufteilung: { text: "Aufteilung prüfen: Stecken Heizkosten in den Nebenkosten?", href: angebot },
    expose: { text: "Exposé ist noch leer (freiwillig)", href: einheitReiterHref(d.einheit.id, "expose") },
  };
  const punkte = fehlt.map((f) => TEXT[f]);
  for (const l of d.bedingungen.luecken) if (AM_ANGEBOT.has(l.feld) && !fehlt.includes("nebenkosten")) punkte.push({ text: l.text, href: angebot });
  const noetig = punkte.filter((p) => p !== TEXT.expose);
  if (noetig.length === 0) return { id, zustand: "erledigt", text: angebotKurz(nv.angebot), punkte, aktion: link("Ändern", angebot) };
  return { id, zustand: "offen", text: "Es fehlt noch etwas, das Links, Schreiben und Vertrag brauchen.", punkte, aktion: link(noetig[0].href === angebot ? "Angebot ergänzen" : "Vermieter eintragen", noetig[0].href!) };
}

function baueInteressenten(d: WegDaten, hier: string): Bau {
  const id = "interessenten";
  if (!d.neuvermietung.offen) return { id, zustand: "erledigt", text: "Entscheidung getroffen." };
  if (d.person === null && d.interessenten === 0 && !d.vertragVonHand)
    return { id, zustand: "offen", text: "Name und eine Kontaktangabe genügen. Besichtigungen tragen Sie an der Person ein.", aktion: link("Interessent anlegen", formularSeite("/interessenten/neu", { wohnung: d.einheit.id }, hier)) };
  return { id, zustand: "erledigt", text: d.person ? `${d.person.name}${d.interessenten > 1 ? ` und ${d.interessenten - 1} weitere` : ""}` : `${d.interessenten} offen` };
}

function baueSelbstauskunft(d: WegDaten): Bau | null {
  const id = "selbstauskunft";
  // Mit der Übernahme sind Eingaben und Links weg; ob es welche gab, weiß dann niemand mehr.
  if (d.mietverhaeltnis || d.vertragVonHand) return null;
  const p = d.person;
  if (!p) return { id, zustand: "offen", freiwillig: true, text: "Die Person füllt sie über einen Link selbst aus; ihn erzeugen Sie an der Person." };
  const seite = `/interessenten/${p.id}`;
  const phase = p.stand === "AUSGEWAEHLT" ? "entscheidung" : "anmietung";
  const erzeugen = `${seite}${mitFormular("", formularName(`interessentenlink-${phase}`))}`;
  if (p.links.ungeprueft && p.links.eingegangen) return { id, zustand: "offen", text: "Es sind neue Angaben eingegangen. Sie gelten erst, wenn Sie sie übernehmen.", aktion: link("Angaben prüfen", `${seite}#eingaben`) };
  if (p.links.eingegangen) return { id, zustand: "erledigt", text: "Angaben eingegangen und geprüft.", aktion: link("Ansehen", `${seite}#eingaben`) };
  if (p.links.gueltig) return { id, zustand: "offen", freiwillig: true, text: "Der Link ist erzeugt, es ist noch nichts eingegangen.", aktion: link("Links ansehen", `${seite}#links`) };
  if (p.stand === "AUSGEWAEHLT" && !p.links.jemals) return { id, zustand: "entfaellt", text: "Sie arbeiten ohne Links; möglich bleibt es unter „Links an die Person“." };
  if (!d.neuvermietung.vermieterVollstaendig) return { id, zustand: "gesperrt", freiwillig: true, text: "Einen Link gibt es erst, wenn Name und Anschrift des Vermieters eingetragen sind.", aktion: link("Vermieter eintragen", "/eigentuemer") };
  return { id, zustand: "offen", freiwillig: true, text: "Die Person kann ihre Angaben über einen Link selbst machen. Es geht auch ohne.", aktion: link("Link erzeugen", erzeugen) };
}

function baueBedingungen(d: WegDaten, hier: string): Bau {
  const id = "bedingungen";
  const { gespeichert, luecken } = d.bedingungen;
  const seite = `/neuvermietungen/${d.neuvermietung.id}/bedingungen`;
  if (d.einheit.stellplatz) return { id, zustand: "entfaellt", text: "Für Stellplätze gibt es keinen Mustervertrag." };
  if (!d.neuvermietung.offen) return gespeichert ? { id, zustand: "erledigt", text: "Festgelegt.", aktion: link("Ansehen", seite) } : { id, zustand: "entfaellt", text: "Nicht vorab festgelegt; alles steht im Mietvertrag." };
  const zurueck = formularSeite(seite, {}, hier);
  const wohnung = `${formularSeite(`/wohnungen/${d.einheit.id}/bearbeiten`, {}, hier)}#${SCHLUESSEL_ANKER}`;
  const punkte = luecken
    .filter((l) => !AM_ANGEBOT.has(l.feld) && !SPAETER.test(l.feld))
    .map((l): WegPunkt => {
      if (l.feld !== SCHLUESSEL_FELD) return { text: l.text, href: feldHref(zurueck, l.feld) };
      return d.einheit.schluesselGepflegt ? { text: "Zahl der Schlüssel aus der Wohnung übernehmen", href: feldHref(zurueck, l.feld) } : { text: "Zahl der Schlüssel an der Wohnung eintragen", href: wohnung };
    });
  if (gespeichert && punkte.length === 0) return { id, zustand: "erledigt", text: "Festgelegt, für den Mietvertrag fehlt nichts.", aktion: link("Ändern", zurueck) };
  if (gespeichert) return { id, zustand: "offen", text: "Gespeichert; für den Mietvertrag fehlt noch:", punkte, aktion: link("Bedingungen ergänzen", punkte[0].href!) };
  return { id, zustand: "offen", text: `Zustand, Reparaturen, Schlüssel, Umlage und Konto.${punkte.length ? " Für den Vertrag fehlt noch:" : ""}`, punkte, aktion: link("Bedingungen festlegen", zurueck) };
}

function baueBescheid(d: WegDaten): Bau | null {
  const id = "bescheid";
  const p = d.person;
  if (d.mietverhaeltnis || d.vertragVonHand || !p?.amt) return null;
  if (!p.amt.zahlt) return { id, zustand: "entfaellt", text: "Es ist nicht eingetragen, dass ein Amt die Miete zahlen soll." };
  const [schreiben, bescheid] = amtSchritte({ schreibenVorhanden: p.amt.schreiben, kostenuebernahmeVorhanden: p.amt.bescheid, stand: p.stand });
  const seite = `/interessenten/${p.id}`;
  if (bescheid.erledigt) return { id, zustand: "erledigt", text: "Der Bescheid über die Kostenübernahme liegt vor.", aktion: link("Ansehen", `${seite}#nachweise`) };
  if (schreiben.erledigt) return { id, zustand: "offen", text: "Mietangebot oder Entwurf ist erzeugt. Jetzt fehlt der Bescheid des Amts; die Person kann ihn auch über den Link hochladen.", aktion: link("Bescheid hochladen", `${seite}${mitFormular("", BESCHEID_ADRESSE)}`) };
  return { id, zustand: "offen", text: "Das Amt braucht die Daten der Wohnung vor dem Vertrag. Damit beantragt die Person die Übernahme der Miete.", aktion: link("Mietangebot erzeugen", `${seite}${mitFormular("", MIETANGEBOT_ADRESSE)}`) };
}

function baueUebernahme(d: WegDaten): Bau {
  const id = "uebernahme";
  const nv = `/neuvermietungen/${d.neuvermietung.id}`;
  if (d.mietverhaeltnis) return { id, zustand: "erledigt", text: `Mietverhältnis ab ${formatiereDatum(d.mietverhaeltnis.beginn)}.`, aktion: link("Zum Mietverhältnis", `/mietverhaeltnisse/${d.mietverhaeltnis.id}`) };
  if (d.vertragVonHand)
    return { id, zustand: "offen", text: "„Vertrag geschlossen“ ist von Hand eingetragen. Ist diese Runde zu Ende, schließen Sie die Neuvermietung ab.", aktion: d.seite === "neuvermietung" ? { art: "abschluss" } : link("Zur Neuvermietung", nv) };
  const p = d.person;
  if (!p && d.interessenten === 0) return { id, zustand: "gesperrt", text: "Dafür braucht es zuerst einen Interessenten." };
  const b = d.belegung;
  if (b?.sperrt) return { id, zustand: "gesperrt", text: b.text, aktion: b.art === "selbstnutzung" ? link("Zur Selbstnutzung", einheitReiterHref(d.einheit.id, "vermietung")) : link("Zum Mietverhältnis", `/mietverhaeltnisse/${b.id}`) };
  const punkte = b ? [{ text: `Hinweis: ${b.text}`, href: null }] : [];
  if (!p) return { id, zustand: "offen", punkte, text: `${d.interessenten} Interessenten sind offen. Öffnen Sie die Person, für die Sie sich entscheiden.`, aktion: link("Person auswählen", `${nv}#interessenten`) };
  if (p.stand === "AUSGEWAEHLT") return { id, zustand: "offen", punkte, text: `${p.name} ist ausgewählt. In der Prüfmaske entsteht das Mietverhältnis.`, aktion: link("Als Mieter übernehmen", `/interessenten/${p.id}/uebernehmen`) };
  return { id, zustand: "offen", punkte, text: `Mit der Entscheidung für ${p.name} geht es weiter zur Prüfmaske. Dort entsteht das Mietverhältnis.`, aktion: { art: "auswahl", text: "Auswählen und übernehmen", interessentId: p.id, version: p.version, name: p.name, stand: p.stand } };
}

const NACH_UEBERNAHME = "Geht erst nach der Übernahme als Mieter.";

function baueMietvertrag(d: WegDaten): Bau {
  const id = "mietvertrag";
  if (d.einheit.stellplatz) return { id, zustand: "entfaellt", text: "Für Stellplätze gibt es keinen Mustervertrag; einen eigenen legen Sie als Dokument ab." };
  const mv = d.mietverhaeltnis;
  if (!mv) return { id, zustand: "gesperrt", text: NACH_UEBERNAHME };
  const v = mv.vertrag;
  const wohnung = `${formularSeite(`/wohnungen/${d.einheit.id}/bearbeiten`, {}, `/mietverhaeltnisse/${mv.id}`)}#${SCHLUESSEL_ANKER}`;
  switch (v.stand) {
    case "fertig":
      return { id, zustand: "erledigt", text: v.grund === "unterschrieben" ? "Von beiden Seiten unterschrieben." : v.grund === "dokument" ? "Liegt als Dokument vor." : "Erzeugt; ein unterschriebenes Exemplar wird nicht erwartet.", aktion: link("Ansehen", mvAbschnittHref(mv.id, "mietvertrag")) };
    case "fehlt":
      return {
        id,
        zustand: "offen",
        text: d.bearbeiten ? `Der Entwurf ist aus Angebot, Bedingungen und Übernahme vorbelegt.${mv.luecken.length ? " Dort fehlt noch:" : ""}` : "Es gibt noch keinen Mietvertrag.",
        punkte: mv.luecken.map((l) => (l.feld === SCHLUESSEL_FELD && !d.einheit.schluesselGepflegt ? { text: "Zahl der Schlüssel an der Wohnung eintragen", href: wohnung } : { text: l.text, href: null })),
        aktion: { art: "vertrag", text: "Mietvertrag erstellen", mietverhaeltnisId: mv.id },
      };
    case "entwurf": {
      const seite = `/mietvertraege/${v.id}`;
      return { id, zustand: "offen", text: mv.luecken.length ? "Der Entwurf ist angelegt. Zum Erzeugen fehlt noch:" : "Der Entwurf ist vollständig. Prüfen und erzeugen Sie ihn.", punkte: mv.luecken.map((l) => ({ text: l.text, href: feldHref(seite, l.feld) })), aktion: link(mv.luecken.length ? "Entwurf fertigstellen" : "Prüfen und erzeugen", seite) };
    }
    case "erzeugt":
      return { id, zustand: "offen", text: "Erzeugt. Jetzt an den Mieter geben und unterschreiben; verschickt wird erst mit Ihrem Klick.", punkte: [{ text: "Schon unterschrieben? Exemplar anhängen", href: exemplarHref(v.id) }], aktion: link("Vertrag senden", `/mietvertraege/${v.id}`) };
    case "gesendet":
      return { id, zustand: "offen", text: "Gesendet. Es fehlt das von beiden Seiten unterschriebene Exemplar.", aktion: link("Exemplar anhängen", exemplarHref(v.id)) };
  }
}
const exemplarHref = (id: string) => `/mietvertraege/${id}${mitFormular("", formularName("vertragsexemplar"))}`;

function baueUebergabe(d: WegDaten): Bau {
  const id = "uebergabe";
  const mv = d.mietverhaeltnis;
  if (!mv) return { id, zustand: "gesperrt", text: NACH_UEBERNAHME };
  if (mv.protokoll?.abgeschlossen) return { id, zustand: "erledigt", text: "Das Protokoll zum Einzug ist abgeschlossen.", aktion: link("Ansehen", `/uebergaben/${mv.protokoll.id}`) };
  if (mv.protokoll) return { id, zustand: "offen", text: "Das Protokoll zum Einzug ist begonnen.", aktion: link("Weiter aufnehmen", `/uebergaben/${mv.protokoll.id}`) };
  if (!protokollPasst("EINZUG", mv, d.heute)) return { id, zustand: "entfaellt", text: "Der Einzug liegt länger als 30 Tage zurück, ein Protokoll gibt es nicht." };
  return { id, zustand: "offen", text: "Protokoll zum Einzug mit Zählerständen, Schlüsseln und Räumen.", aktion: link("Übergabe vorbereiten", mvAbschnittHref(mv.id, "uebergaben")) };
}

/** Offene Punkte, die auch Betrachter sehen: Sie stehen ohnehin auf der Seite. */
const OHNE_RECHT_SICHTBAR = new Set<WegSchrittId>(["angebot", "uebernahme"]);

/** Schritte der Seite; null, wenn es nichts (mehr) zu führen gibt: abgesagt, ohne Vermietung beendet, beendet oder alles erledigt. */
export function neuvermietungsWeg(d: WegDaten): Weg | null {
  const mv = d.mietverhaeltnis;
  if (mv ? mv.ende !== null && mv.ende.getTime() < d.heute.getTime() : !d.neuvermietung.offen) return null;
  if (d.seite === "interessent" && !mv && !d.vertragVonHand && (!d.person || istBeendet(d.person.stand))) return null;
  const hier = d.seite === "interessent" && d.person ? `/interessenten/${d.person.id}` : `/neuvermietungen/${d.neuvermietung.id}`;
  const ende = [baueMietvertrag(d), baueUebergabe(d)];
  if (mv && ende.every((x) => x.zustand === "erledigt" || x.zustand === "entfaellt")) return null;
  const bau = d.seite === "mietverhaeltnis" ? ende : [baueAngebot(d), d.seite === "neuvermietung" ? baueInteressenten(d, hier) : null, baueSelbstauskunft(d), baueBedingungen(d, hier), baueBescheid(d), baueUebernahme(d), ...ende];
  const da = bau.filter((x) => x !== null);
  const dran = da.find((x) => x.zustand === "offen" && !x.freiwillig);
  const aktuell = dran ?? da.find((x) => x.zustand === "gesperrt") ?? da.find((x) => x.zustand === "offen") ?? da[0];
  let nr = 0;
  const schritte = da.map((x): WegSchritt => ({
    id: x.id,
    titel: TITEL[x.id],
    zustand: x === dran ? "dran" : x.zustand,
    nr: x.zustand === "entfaellt" ? null : ++nr,
    freiwillig: x.freiwillig ?? false,
    text: x.text,
    punkte: d.bearbeiten ? (x.punkte ?? []) : OHNE_RECHT_SICHTBAR.has(x.id) ? (x.punkte ?? []).map((p) => ({ ...p, href: null })) : [],
    aktion: d.bearbeiten ? (x.aktion ?? null) : null,
  }));
  return { schritte, aktuell: aktuell.id, von: nr };
}
