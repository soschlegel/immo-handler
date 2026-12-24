// Mustertext „Aufhebungsvertrag“ der App (Paket „kuendigung“): eigene, schlichte Formulierungen, nicht aus fremden Mustern
// übernommen. Reine Funktionen (Vorschau und PDF). Jede inhaltliche Änderung am Text erhöht die Version.
//
// Regeln des Texts:
// 1. Ende, Rückgabe, Schlüssel und Übergabeprotokoll immer; Kaution nach den gesetzlichen Regeln; Betriebskosten für die
//    Mietzeit. Kein Verzicht auf Ansprüche als Vorgabe – so etwas steht nur im Vertrag, wenn der Anwender es selbst schreibt.
// 2. Ausgleichszahlung, Einbauten/Renovierung und sonstige Vereinbarungen erscheinen nur, wenn sie ausgefüllt sind; Freitext
//    wird unverändert übernommen.
// 3. Fehlende Pflichtangaben stehen als „[fehlt: …]“ im Text (nur Vorschau).
// 4. Seit Fassung 1.1: Der Vertrag schließt die stillschweigende Verlängerung nach § 545 BGB aus (Vorgabe des Eigentümers;
//    Vorschrift nachgelesen am 24.12.2026 unter https://www.gesetze-im-internet.de/bgb/__545.html).

import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { freitextAbsaetze, nummeriere, type Baustein, type Vertrag } from "@/lib/mietvertrag/vertrag";
import { mietsacheWort } from "@/lib/nutzung";
import { aufhebungWerte, type Aufhebungsangaben } from "./angaben";

export const AUFHEBUNG_VORLAGE = { version: "1.1", stand: "24.12.2026" } as const;
export const AUFHEBUNG_TITEL = "Aufhebungsvertrag zum Mietverhältnis";

export const AUFHEBUNG_HINWEISBLATT = {
  titel: "Hinweise zu diesem Vertragsmuster",
  kennzeichnung: "Dieses Blatt ist nicht Teil des Aufhebungsvertrags. Bitte vor der Unterschrift abtrennen.",
  absaetze: [
    `Der folgende Text ist ein Muster der App „Immobilienverwaltung“ (Vorlage ${AUFHEBUNG_VORLAGE.version}, Stand ${AUFHEBUNG_VORLAGE.stand}). Er wurde nicht anwaltlich geprüft.`,
    "Die App leistet keine Rechtsberatung. Lassen Sie den Vertrag vor der Verwendung prüfen, etwa durch eine Rechtsanwältin oder einen Rechtsanwalt.",
    "Ein Aufhebungsvertrag beendet das Mietverhältnis im Einvernehmen. Er kommt nur zustande, wenn alle Vermieter und alle Mieter unterschreiben.",
    "Freie Vereinbarungen (Ausgleichszahlung, Einbauten, Renovierung, Sonstiges) sind unverändert übernommen und nicht geprüft.",
  ],
} as const;

export function setzeAufhebungsvertrag(a: Aufhebungsangaben): Vertrag {
  const { werte: w } = aufhebungWerte(a);
  const luecken: string[] = [];
  const t = (wert: string, bezeichnung: string) => {
    if (wert.trim()) return wert.trim();
    luecken.push(bezeichnung);
    return `[fehlt: ${bezeichnung}]`;
  };
  const tag = (d: Date | null, bezeichnung: string) => t(formatiereDatum(d), bezeichnung);
  const einzeilig = (x: string) => x.replace(/\s*\n\s*/g, ", ");
  const sache = mietsacheWort(a.art, "akkusativ");
  const stellplatz = a.art === "STELLPLATZ";

  const bausteine: Baustein[] = [
    {
      id: "gegenstand",
      titel: "Mietverhältnis",
      absaetze: [
        {
          text:
            `Zwischen den Parteien besteht ein Mietverhältnis über ${sache} „${t(a.bezeichnung, "Bezeichnung der Mietsache")}“, ${t(a.strasse, "Straße")}, ${t(a.plz, "PLZ")} ${t(a.ort, "Ort")}. ` +
            `Es hat am ${tag(w.mietbeginn, "Beginn des Mietverhältnisses")} begonnen.${w.mietvertragVom ? ` Grundlage ist der Mietvertrag vom ${formatiereDatum(w.mietvertragVom)}.` : ""}`,
        },
      ],
    },
    {
      id: "ende",
      titel: "Ende des Mietverhältnisses",
      absaetze: [
        { text: `Die Parteien beenden das Mietverhältnis im Einvernehmen mit Ablauf des ${tag(w.ende, "Ende des Mietverhältnisses")}. Eine Kündigung ist dafür nicht nötig.` },
        { text: "Bis zu diesem Tag gelten die Vereinbarungen des Mietvertrags weiter, auch die Pflicht zur Zahlung der Miete." },
        { text: "Setzt der Mieter den Gebrauch der Mietsache nach dem Ende des Mietverhältnisses fort, verlängert sich das Mietverhältnis dadurch nicht. § 545 BGB findet keine Anwendung." },
      ],
    },
    {
      id: "rueckgabe",
      titel: "Rückgabe",
      absaetze: [
        { text: `Der Mieter gibt ${sache} spätestens am ${tag(w.rueckgabeAm, "Tag der Rückgabe")} geräumt zurück und übergibt dabei alle Schlüssel${stellplatz ? " und Handsender" : ""}, auch nachgemachte.` },
        { text: `Bei der Rückgabe nehmen die Parteien gemeinsam ein Übergabeprotokoll auf. Es hält den Zustand${stellplatz ? " und die übergebenen Schlüssel" : ", die übergebenen Schlüssel und die Zählerstände"} fest.` },
      ],
    },
    {
      id: "abrechnung",
      titel: "Kaution und Betriebskosten",
      absaetze: [
        { text: "Eine geleistete Kaution rechnet der Vermieter nach der Rückgabe nach den gesetzlichen Regeln ab." },
        { text: "Sind Vorauszahlungen auf Betriebskosten vereinbart, rechnet der Vermieter sie für die Zeit bis zum Ende des Mietverhältnisses ab. Es gelten der Mietvertrag und die gesetzlichen Fristen." },
      ],
    },
  ];
  if (a.ausgleich !== "KEINER") {
    const [zahlt, bekommt] = a.ausgleich === "MIETER" ? ["Der Vermieter", "den Mieter"] : ["Der Mieter", "den Vermieter"];
    const betrag = t(w.ausgleichCent === null ? "" : formatiereEuro(w.ausgleichCent), "Betrag der Ausgleichszahlung");
    bausteine.push({ id: "ausgleich", titel: "Ausgleichszahlung", absaetze: [{ text: `${zahlt} zahlt an ${bekommt} einmalig ${betrag}. Der Betrag ist am ${tag(w.ausgleichFaelligAm, "Fälligkeit der Ausgleichszahlung")} fällig.` }] });
  }
  const frei = (id: string, titel: string, inhalt: string) => {
    if (inhalt.trim()) bausteine.push({ id, titel, absaetze: freitextAbsaetze(inhalt).map((x) => ({ text: x })) });
  };
  frei("einbauten", "Einbauten und Renovierung", a.einbauten);
  frei("sonstiges", "Sonstige Vereinbarungen", a.sonstiges);
  bausteine.push({
    id: "schluss",
    titel: "Schlussbestimmungen",
    absaetze: [
      { text: "Änderungen und Ergänzungen dieses Vertrags brauchen die Schriftform." },
      { text: "Ist eine Bestimmung dieses Vertrags unwirksam, bleiben die übrigen gültig. An die Stelle der unwirksamen Bestimmung tritt die gesetzliche Regelung." },
    ],
  });

  const mehrereVermieter = a.vermieter.length > 1;
  const vermieter = (a.vermieter.length > 0 ? a.vermieter : [{ name: "", anschrift: "", vertreter: "" }]).map((v, i) => {
    const nr = mehrereVermieter ? ` ${i + 1}` : "";
    return `${t(v.name, `Name des Vermieters${nr}`)}, ${einzeilig(t(v.anschrift, `Anschrift des Vermieters${nr}`))}${v.vertreter.trim() ? `, vertreten durch ${v.vertreter.trim()}` : ""}`;
  });
  const mieter = a.mieter.length > 0 ? a.mieter : [{ name: "" }];
  return {
    titel: AUFHEBUNG_TITEL,
    einleitung: "schließen folgenden Aufhebungsvertrag:",
    vorlage: { ...AUFHEBUNG_VORLAGE },
    parteien: { vermieter, mieter: mieter.map((m, i) => [t(m.name, `Name von Mieter ${i + 1}`)]), ...(mehrereVermieter ? { mehrereVermieter: true } : {}) },
    paragraphen: nummeriere(bausteine),
    anlagen: [],
    abschluss: { ort: a.abschlussOrt.trim(), datum: formatiereDatum(w.abschlussDatum) },
    unterschriften: [
      ...a.vermieter.map((v, i) => ({ beschriftung: mehrereVermieter ? `Vermieter ${i + 1}` : "Vermieter", name: `${v.name.trim()}${v.vertreter.trim() ? `, vertreten durch ${v.vertreter.trim()}` : ""}` })),
      ...a.mieter.map((m, i) => ({ beschriftung: a.mieter.length > 1 ? `Mieter ${i + 1}` : "Mieter", name: m.name.trim() })),
    ],
    luecken,
  };
}
