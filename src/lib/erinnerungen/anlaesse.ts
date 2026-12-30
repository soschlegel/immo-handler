// Anlässe der Erinnerungen und ihre neutralen Texte für Mitteilungen am Gerät (Paket „erinnerungen“). Reine Daten.
//
// Datenschutz der Mitteilung (Vorgabe): Der Text läuft verschlüsselt über den Push-Dienst des Browser-Herstellers
// und erscheint auf dem Sperrbildschirm. Deshalb hier nur neutrale Texte ohne Namen von Mietern, ohne Beträge und
// ohne Titel; Einzelheiten nur in der App oder, wenn die Person es einschaltet, „mit Einzelheiten“.

/** Schalter in den Einstellungen; ein Schalter kann mehrere Anlässe umfassen (Rückstand und „ausgeglichen“). */
export const ANLASS_SCHALTER = ["aufgaben", "vertraege", "rueckstaende", "zinsbindung", "energieausweis", "befristung", "nebenkosten", "kaution", "mahnfristen", "mietvertrag", "mietanpassung", "schadensmeldung", "schaeden", "interessenten", "loeschdatum", "mieterdateien", "woche"] as const;
export type AnlassSchalter = (typeof ANLASS_SCHALTER)[number];

export const SCHALTER_TEXT: Record<AnlassSchalter, { titel: string; hinweis: string }> = {
  aufgaben: { titel: "Fällige und überfällige Aufgaben", hinweis: "Ab dem Fälligkeitstag, bis die Aufgabe erledigt ist." },
  vertraege: { titel: "Kündigungstermine von Verträgen", hinweis: "Vorlauf unten einstellbar." },
  rueckstaende: { titel: "Mietrückstände", hinweis: "Nach der Schonfrist des Mietkontos; dazu ein Hinweis, wenn der Rückstand ausgeglichen ist." },
  zinsbindung: { titel: "Ende der Zinsbindung", hinweis: "Ab zwölf Monate vorher." },
  energieausweis: { titel: "Ablauf des Energieausweises", hinweis: "Ab 90 Tage vorher, danach bis ein gültiger Ausweis eingetragen ist." },
  befristung: { titel: "Ende befristeter Mietverhältnisse", hinweis: "Ab 90 Tage vor dem Ende." },
  nebenkosten: { titel: "Frist der Nebenkostenabrechnung", hinweis: "90, 30 und 7 Tage vor dem 31.12. des Folgejahres." },
  // Paket „kaution“
  kaution: { titel: "Kaution", hinweis: "Wenn eine Rate nach der Schonfrist fehlt, und nach dem Auszug, bis die Kaution abgerechnet ist." },
  mahnfristen: { titel: "Frist einer Zahlungserinnerung oder Mahnung", hinweis: "Wenn die Frist abgelaufen ist und der Rückstand noch besteht." },
  // Paket „vertrag“
  mietvertrag: { titel: "Mietvertrag noch nicht unterschrieben", hinweis: "14 Tage nach dem Erzeugen, bis das unterschriebene Exemplar angehängt ist." },
  // Paket „mieterhoehung“
  mietanpassung: { titel: "Mieterhöhung und Staffelmiete", hinweis: "Ab 14 Tage vor dem Ende der Zustimmungsfrist, wenn eine Indexanpassung noch nicht übernommen ist, und ab 30 Tage vor der nächsten Staffel." },
  // Paket „schaeden“
  schadensmeldung: { titel: "Schadensmeldung eines Mieters", hinweis: "Wenn ein Mieter im Mieterbereich einen Schaden meldet (bis Sie den Status ändern) oder etwas nachreicht (bis Sie etwas in den Verlauf, zum Handwerker oder zum Termin eintragen). Meldet er einen Notfall, kommt die Mitteilung sofort und auch in der Ruhezeit, danach einmal am Tag, bis Sie reagieren. Ausgeschaltet kommt sie auch im Notfall nicht." },
  schaeden: { titel: "Offene Schäden", hinweis: "Offene Notfälle (mit täglicher Erinnerung, bis jemand beauftragt ist oder ein Termin steht) und Schäden, an denen sich seit 14 Tagen nichts bewegt hat." },
  // Paket „interessenten“
  interessenten: { titel: "Interessenten", hinweis: "Wenn über einen Link Angaben eines Interessenten eingehen (bis Sie sie geprüft haben) und wenn Daten zu löschen sind: nach einer Absage, nach dem Vertragsschluss oder wenn sich sechs Monate nichts bewegt hat (einmal am Tag, bis gelöscht ist). Dazu, wenn ein Link nach falschen PINs gesperrt ist oder in zwei Tagen abläuft, ohne dass etwas eingegangen ist." },
  loeschdatum: { titel: "Löschdatum von Dokumenten", hinweis: "Wenn das Löschdatum eines Dokuments erreicht ist, zum Beispiel ein Jahr nach Mietbeginn bei den Nachweisen eines Mieters (einmal am Tag, bis gelöscht oder das Datum geändert ist)." },
  // Paket „luecken3“
  mieterdateien: { titel: "Speicher für Dateien von Mietern", hinweis: "Wenn unter der eigenen Mieter-Adresse Fotos oder Nachweise abgelehnt wurden, weil der Speicher für neue Dateien voll ist. Nur für Administratoren." },
  woche: { titel: "Wochenübersicht", hinweis: "Montags ab 7 Uhr: was diese Woche ansteht, offene Rückstände, neue Dateien im Eingang." },
};

export const ANLAESSE = ["aufgabe", "vertrag", "rueckstand", "ausgeglichen", "zinsbindung", "energieausweis", "befristung", "nebenkosten", "kaution-offen", "kaution-abrechnen", "mahnfrist", "unterschrift-fehlt", "unterschrift-verknuepfen", "mieterhoehung-frist", "index-uebernehmen", "staffel", "schaden-meldung", "schaden-notfallmeldung", "schaden-ergaenzung", "schaden-notfall", "schaden-stillstand", "interessent-angaben", "interessent-loeschen", "interessent-link-gesperrt", "interessent-link-ablauf", "dokument-loeschen", "mieter-eingang-voll", "woche"] as const;
export type Anlass = (typeof ANLAESSE)[number];

export const ANLASS_SCHALTER_VON: Record<Anlass, AnlassSchalter> = {
  aufgabe: "aufgaben",
  vertrag: "vertraege",
  rueckstand: "rueckstaende",
  ausgeglichen: "rueckstaende",
  zinsbindung: "zinsbindung",
  energieausweis: "energieausweis",
  befristung: "befristung",
  nebenkosten: "nebenkosten",
  "kaution-offen": "kaution",
  "kaution-abrechnen": "kaution",
  mahnfrist: "mahnfristen",
  "unterschrift-fehlt": "mietvertrag",
  "unterschrift-verknuepfen": "mietvertrag",
  "mieterhoehung-frist": "mietanpassung",
  "index-uebernehmen": "mietanpassung",
  staffel: "mietanpassung",
  "schaden-meldung": "schadensmeldung",
  "schaden-notfallmeldung": "schadensmeldung",
  "schaden-ergaenzung": "schadensmeldung",
  "schaden-notfall": "schaeden",
  "schaden-stillstand": "schaeden",
  "interessent-angaben": "interessenten",
  "interessent-loeschen": "interessenten",
  "interessent-link-gesperrt": "interessenten",
  "interessent-link-ablauf": "interessenten",
  "dokument-loeschen": "loeschdatum",
  "mieter-eingang-voll": "mieterdateien",
  woche: "woche",
};

/** Ereignisse: bleiben, bis sie gelesen sind (werden nicht zurückgezogen). Alle anderen gelten, solange der Anlass besteht. */
export const EREIGNISSE: readonly Anlass[] = ["ausgeglichen", "woche"];

export function istEreignis(anlass: string): boolean {
  return (EREIGNISSE as readonly string[]).includes(anlass);
}

/**
 * Anlässe, deren Mitteilung die Ruhezeit durchbricht (Paket „nacharbeit6“); alle anderen warten bis zu ihrem Ende. Ob der
 * Anlass eingeschaltet ist, gilt unverändert. Sofort statt mit dem nächsten Lauf: `planeSofortlauf` (jobs/sofortlauf.ts).
 */
export const DURCHBRICHT_RUHEZEIT: readonly Anlass[] = ["schaden-notfallmeldung"];

export function durchbrichtRuhezeit(anlass: string): boolean {
  return (DURCHBRICHT_RUHEZEIT as readonly string[]).includes(anlass);
}

/**
 * Anlässe, die sich täglich wiederholen, solange niemand reagiert hat (Paket „nacharbeit7“): Derselbe Hinweis wird wieder ungelesen
 * und geht noch einmal als Mitteilung hinaus – höchstens einmal am Kalendertag, ab 7 Uhr und nie in
 * der Ruhezeit (die Ausnahme oben gilt nur für die erste Mitteilung). Wann „niemand reagiert hat“, sagt der Anlass selbst
 * (`Fund.wiederholen`); das Fällige bestimmt `wiederholungFaellig` (./regeln.ts).
 */
export const TAEGLICH_WIEDERHOLT: readonly Anlass[] = ["schaden-notfallmeldung", "schaden-notfall", "interessent-loeschen", "dokument-loeschen"];

export function wirdTaeglichWiederholt(anlass: string): boolean {
  return (TAEGLICH_WIEDERHOLT as readonly string[]).includes(anlass);
}

/** Neutraler Text für einen Hinweis bzw. für n Hinweise desselben Anlasses. */
export function neutralerText(anlass: string, n = 1, daten?: { anzahl?: number } | null): string {
  const mehr = n > 1;
  switch (anlass) {
    case "aufgabe":
      return mehr ? `${n} Aufgaben sind fällig` : "Eine Aufgabe ist fällig";
    case "vertrag":
      return mehr ? `${n} Verträge können bald gekündigt werden` : "Ein Vertrag kann bald gekündigt werden";
    case "rueckstand":
      return mehr ? `${n} Mietverhältnisse sind im Rückstand` : "Ein Mietverhältnis ist im Rückstand";
    case "ausgeglichen":
      return mehr ? `${n} Mietrückstände sind ausgeglichen` : "Ein Mietrückstand ist ausgeglichen";
    case "zinsbindung":
      return mehr ? `Bei ${n} Darlehen endet bald die Zinsbindung` : "Bei einem Darlehen endet bald die Zinsbindung";
    case "energieausweis":
      return mehr ? `${n} Energieausweise laufen ab` : "Ein Energieausweis läuft ab";
    case "befristung":
      return mehr ? `${n} befristete Mietverhältnisse enden bald` : "Ein befristetes Mietverhältnis endet bald";
    case "nebenkosten":
      return mehr ? `Für ${n} Mietverhältnisse läuft die Abrechnungsfrist` : "Die Frist für eine Nebenkostenabrechnung läuft";
    case "kaution-offen":
      return mehr ? `Bei ${n} Mietverhältnissen fehlt ein Teil der Kaution` : "Bei einem Mietverhältnis fehlt ein Teil der Kaution";
    case "kaution-abrechnen":
      return mehr ? `${n} Kautionen sind noch abzurechnen` : "Eine Kaution ist noch abzurechnen";
    case "mahnfrist":
      return mehr ? `${n} Zahlungsfristen sind abgelaufen` : "Eine Zahlungsfrist ist abgelaufen";
    case "unterschrift-fehlt":
      return mehr ? `${n} Mietverträge sind noch nicht unterschrieben` : "Ein Mietvertrag ist noch nicht unterschrieben";
    case "unterschrift-verknuepfen":
      return mehr ? `${n} unterschriebene Mietverträge verknüpfen?` : "Unterschriebenen Mietvertrag verknüpfen?";
    case "mieterhoehung-frist":
      return mehr ? `Bei ${n} Mieterhöhungen endet die Zustimmungsfrist` : "Bei einer Mieterhöhung endet die Zustimmungsfrist";
    case "index-uebernehmen":
      return mehr ? `${n} Indexanpassungen sind noch zu übernehmen` : "Eine Indexanpassung ist noch zu übernehmen";
    case "staffel":
      return mehr ? `Bei ${n} Mietverhältnissen beginnt bald eine neue Staffel` : "Bei einem Mietverhältnis beginnt bald eine neue Staffel";
    case "schaden-meldung":
      return mehr ? `${n} Schäden wurden im Mieterbereich gemeldet` : "Im Mieterbereich wurde ein Schaden gemeldet";
    case "schaden-notfallmeldung":
      return mehr ? `${n} Notfälle wurden im Mieterbereich gemeldet` : "Im Mieterbereich wurde ein Notfall gemeldet";
    case "schaden-ergaenzung":
      return mehr ? `Zu ${n} Schäden gibt es neue Angaben` : "Zu einem Schaden gibt es neue Angaben";
    case "schaden-notfall":
      return mehr ? `${n} Notfälle sind offen` : "Ein Notfall ist offen";
    case "schaden-stillstand":
      return mehr ? `${n} Schäden sind seit 14 Tagen ohne Bewegung` : "Ein Schaden ist seit 14 Tagen ohne Bewegung";
    case "interessent-angaben":
      return mehr ? `Angaben von ${n} Interessenten eingegangen` : "Angaben eines Interessenten eingegangen";
    case "interessent-loeschen":
      return mehr ? `Daten von ${n} Interessenten sind zu löschen` : "Daten eines Interessenten sind zu löschen";
    case "interessent-link-gesperrt":
      return mehr ? `${n} Einladungslinks sind gesperrt` : "Ein Einladungslink ist gesperrt";
    case "interessent-link-ablauf":
      return mehr ? `${n} Einladungslinks laufen bald ab` : "Ein Einladungslink läuft bald ab";
    case "dokument-loeschen":
      return mehr ? `${n} Dokumente sind zu löschen` : "Ein Dokument ist zu löschen";
    case "mieter-eingang-voll":
      return "Der Speicher für Dateien von Mietern ist voll";
    case "woche": {
      const a = daten?.anzahl ?? 0;
      return a > 0 ? `Wochenübersicht: ${a} ${a === 1 ? "Hinweis" : "Hinweise"}` : "Wochenübersicht";
    }
    default:
      return mehr ? `${n} neue Hinweise` : "Ein neuer Hinweis";
  }
}

export interface MitteilungsEintrag {
  anlass: string;
  daten?: { anzahl?: number } | null;
  /** nur „mit Einzelheiten“ */
  titel?: string;
  text?: string;
  ziel: string;
}

export interface Mitteilung {
  titel: string;
  text: string;
  ziel: string;
}

const APP = "Immobilienverwaltung";
export const ZIEL_LISTE = "/was-steht-an";

/**
 * Eine Mitteilung für alle neuen Hinweise einer Person (gebündelt, z. B. nach der Ruhezeit). Ein Hinweis: sein Text
 * (neutral bzw. mit Einzelheiten), Klick öffnet sein Ziel; mehrere: „3 neue Hinweise“ mit den neutralen Zeilen je
 * Anlass, Klick öffnet „Was steht an“.
 */
export function baueMitteilung(eintraege: readonly MitteilungsEintrag[], einzelheiten: boolean): Mitteilung | null {
  if (eintraege.length === 0) return null;
  if (eintraege.length === 1) {
    const e = eintraege[0];
    if (einzelheiten && e.titel) return { titel: e.titel, text: e.text ?? "", ziel: e.ziel };
    return { titel: APP, text: neutralerText(e.anlass, 1, e.daten), ziel: e.ziel };
  }
  const zeilen: string[] = [];
  if (einzelheiten && eintraege.every((e) => e.titel)) {
    for (const e of eintraege.slice(0, 5)) zeilen.push(e.titel!);
    if (eintraege.length > 5) zeilen.push(`… und ${eintraege.length - 5} weitere`);
  } else {
    const je = new Map<string, MitteilungsEintrag[]>();
    for (const e of eintraege) je.set(e.anlass, [...(je.get(e.anlass) ?? []), e]);
    for (const [anlass, liste] of je) zeilen.push(neutralerText(anlass, liste.length, liste[0].daten));
  }
  return { titel: `${APP}: ${eintraege.length} neue Hinweise`, text: zeilen.join("\n"), ziel: ZIEL_LISTE };
}
