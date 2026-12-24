// Schreiben „Bestätigung Ihrer Kündigung“ an die Mieter (Paket „kuendigung“): eigener Mustertext der App mit
// Versionskennung. Reine Funktionen. Muster ohne Rechtsberatung; nicht aus fremden Formularen übernommen.
//
// Regeln des Texts:
// 1. Nur bei Kündigung durch den Mieter. Der Text bestätigt den Eingang und nennt das Mietende. Er sagt nichts zur
//    Wirksamkeit, stellt keine Forderungen (auch nicht zu Schönheitsreparaturen) und droht nichts an.
// 2. Zeitform nach dem Datum des Schreibens (`zeitform`): „endet am“ bis einschließlich zum letzten Tag, danach „hat am …
//    geendet“. Ist die Mietsache schon zurückgegeben (abgeschlossenes Auszugsprotokoll), entfallen Termin, Schlüssel und
//    Zählerablesung.
// 3. Kaution: „nach der Rückgabe“, ohne Frist und Betrag; ohne vereinbarte Kaution entfällt der Satz. Betriebskosten: mit der
//    nächsten Abrechnung; ohne Vorauszahlung entfällt der Satz.
// 4. Gilt wegen einer Kündigung des Vermieters ein früheres Ende (`nachMieterkuendigung`), nennt der Text beide Tage: den nach
//    der Kündigung des Mieters und den, von dem der Vermieter ausgeht. Termin und Fristen folgen dem geltenden Ende. „Ausgehen“
//    statt „enden“, weil die App nicht prüft, ob die Kündigung des Vermieters wirksam ist (Regel 1).
// 5. „ich“/„wir“, Anrede, Absender und Kontakt: src/lib/schreiben/.

import { formatiereDatum } from "@/lib/datum";
import { zeitform } from "@/lib/kaution/zeitpunkt";
import { mietsacheWort } from "@/lib/nutzung";
import { adresseText, briefForm, briefRahmen, kontaktSatz, mietsacheText, saetze, type Brief, type BriefMieter, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { Anschrift } from "@/lib/schreiben/empfaenger";

export const BESTAETIGUNG_VORLAGE = { version: "1.1", stand: "24.12.2026" } as const;
export const BESTAETIGUNG_TITEL = "Bestätigung Ihrer Kündigung";

export interface BestaetigungEingabe {
  vermieter: BriefVermieter[];
  mieter: BriefMieter[];
  mietsache: Mietsache;
  empfaenger?: Anschrift;
  datum: Date;
  /** Datum des Kündigungsschreibens (leer = nicht bekannt) */
  datumSchreiben: Date | null;
  zugangAm: Date;
  /** geltendes Mietende */
  ende: Date;
  /** nur wenn die Kündigung des Vermieters früher wirkt: Ende nach der Kündigung des Mieters, Datum des Schreibens des Vermieters */
  nachMieterkuendigung?: { ende: Date; vermieterSchreibenVom: Date | null } | null;
  /** Tag der Rückgabe laut abgeschlossenem Auszugsprotokoll */
  zurueckgegebenAm: Date | null;
  mitKaution: boolean;
  mitVorauszahlung: boolean;
  zusatz: string | null;
}

export function baueBestaetigung(e: BestaetigungEingabe): Brief {
  const { form, f } = briefForm(e.vermieter);
  const rahmen = briefRahmen({ ...e, titel: BESTAETIGUNG_TITEL });
  const vorbei = zeitform(e.ende, e.datum) === "vergangen";
  const zurueck = e.zurueckgegebenAm !== null && e.zurueckgegebenAm.getTime() <= e.datum.getTime();
  const genitiv = mietsacheWort(e.mietsache.art, "genitiv");
  const vom = e.datumSchreiben ? ` vom ${formatiereDatum(e.datumSchreiben)}` : "";
  const mietverhaeltnis = `das Mietverhältnis über ${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)}`;
  const frueher = e.nachMieterkuendigung;
  const endeSatz = frueher
    ? `Nach Ihrer Kündigung ${zeitform(frueher.ende, e.datum) === "vergangen" ? `hätte ${mietverhaeltnis} am ${formatiereDatum(frueher.ende)} geendet` : `würde ${mietverhaeltnis} am ${formatiereDatum(frueher.ende)} enden`}. ` +
      `Wegen ${f("meiner", "unserer")} Kündigung${frueher.vermieterSchreibenVom ? ` vom ${formatiereDatum(frueher.vermieterSchreibenVom)}` : ""} ${f("gehe ich", "gehen wir")} vom früheren Ende am ${formatiereDatum(e.ende)} aus.`
    : `Das${mietverhaeltnis.slice(3)} ${vorbei ? `hat am ${formatiereDatum(e.ende)} geendet` : `endet am ${formatiereDatum(e.ende)}`}.`;
  const absaetze = [`${f("ich habe", "wir haben")} Ihre Kündigung${vom} am ${formatiereDatum(e.zugangAm)} erhalten. ${endeSatz}`];
  if (!zurueck) {
    absaetze.push(
      `Für die Übergabe ${genitiv} ${f("möchte ich", "möchten wir")} gern rechtzeitig einen Termin mit Ihnen abstimmen. Bitte nennen Sie ${f("mir", "uns")} ein bis zwei Tage${vorbei ? "" : ` bis zum ${formatiereDatum(e.ende)}`}, die Ihnen passen.`,
      e.mietsache.art === "STELLPLATZ"
        ? "Bitte bringen Sie zur Übergabe alle Schlüssel und Handsender mit, auch nachgemachte."
        : "Bitte bringen Sie zur Übergabe alle Schlüssel mit, auch nachgemachte und die für Briefkasten und Keller. Die Zählerstände lesen wir bei der Übergabe gemeinsam ab und halten sie im Protokoll fest.",
    );
  }
  absaetze.push(
    saetze(
      e.mitKaution && `Über die Kaution ${f("rechne ich", "rechnen wir")} nach der Rückgabe ${genitiv} ab.`,
      e.mitVorauszahlung && "Die Betriebskosten für Ihre Mietzeit erhalten Sie mit der nächsten Abrechnung.",
      `Bitte teilen Sie ${f("mir", "uns")}${e.mitKaution || e.mitVorauszahlung ? " dafür" : ""} Ihre neue Anschrift und eine Bankverbindung für mögliche Guthaben mit.`,
    ),
  );
  if (e.zusatz?.trim()) absaetze.push(e.zusatz.trim());
  absaetze.push(saetze(`Haben Sie Fragen, melden Sie sich gern bei ${f("mir", "uns")}.`, kontaktSatz(e.vermieter, form)));
  return {
    ...rahmen,
    betreff: `${BESTAETIGUNG_TITEL} – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: absaetze,
    tabelle: null,
    nachTabelle: [],
    vorlage: `Mustertext Kündigungsbestätigung ${BESTAETIGUNG_VORLAGE.version}, Stand ${BESTAETIGUNG_VORLAGE.stand}`,
  };
}
