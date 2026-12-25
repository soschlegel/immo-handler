// Aufbau der Liste in der Dokumentauswahl (Paket „dokumente2“): Gruppe „Passend“, dahinter „Weitere Dokumente anzeigen“, je
// Kategorie eine Überschrift, neueste zuerst, ältere Fassungen eingeklappt. Reine Funktionen; der Baustein zeichnet nur.

import { istRolle, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { listenJahr } from "./abschnitt";
import { neuesteZuerst, ortText, type DokumentEintrag } from "./eintrag";
import { gruppiereFassungen, type Fassungen } from "./fassungen";
import { KATEGORIE_BEZEICHNUNG } from "./kategorien";
import { istPassend, istWaehlbar, sortiertPassende, type PassendKontext, type Verwendung } from "./passend";
import { suchtext } from "./suchtext";

/** Ab so vielen Dokumenten hat die Auswahl ein Suchfeld (wie die Ortsauswahl). */
export const DOKUMENT_SUCHE_AB = 8;

/**
 * So viele Dokumente bekommt eine Auswahl auf einmal; darüber sucht und blättert sie auf dem Server. 200 Einträge sind rund
 * 80 KB in der Seite – mehr würde jede Seite mit einem Dialog bremsen, und durch mehr als 200 Zeilen scrollt niemand.
 */
export const DOKUMENTE_JE_SEITE = 200;

export type AuswahlZeile =
  | { art: "dokument"; schluessel: string; eintrag: DokumentEintrag; eingerueckt: boolean }
  /** klappt die älteren Fassungen von `zu` auf und zu */
  | { art: "fassungen"; schluessel: string; zu: string; anzahl: number; offen: boolean }
  | { art: "weitere"; schluessel: string; anzahl: number };

export interface AuswahlGruppe {
  schluessel: string;
  titel: string | null;
  zeilen: AuswahlZeile[];
}

/** Suche: Jedes Wort muss in Titel, Dateiname, Kategorie, Ort oder Jahr vorkommen. */
export function sucheDokumente<T extends DokumentEintrag>(liste: readonly T[], suche: string): T[] {
  const worte = suchtext(suche).split(" ").filter(Boolean);
  if (worte.length === 0) return [...liste];
  return liste.filter((d) => {
    const text = suchtext([d.titel, d.dateiname, KATEGORIE_BEZEICHNUNG[d.kategorie], istRolle(d.abrechnungsRolle) && ROLLE_BEZEICHNUNG[d.abrechnungsRolle], ortText(d), d.ort?.einheit, d.ort?.objekt?.name, listenJahr(d), d.datum?.split("-").reverse().join(".")].filter(Boolean).join(" "));
    return worte.every((w) => text.includes(w));
  });
}

export function baueAuswahl(p: {
  eintraege: readonly DokumentEintrag[];
  verwendung: Verwendung;
  kontext?: PassendKontext;
  suche: string;
  /** gewählte Id: ihr Eintrag ist immer zu sehen */
  wert: string;
  /** „Weitere Dokumente anzeigen“ ist gewählt */
  alle: boolean;
  /** Ids der neuesten Fassungen, deren ältere aufgeklappt sind */
  offen: ReadonlySet<string>;
}): AuswahlGruppe[] {
  const waehlbar = p.eintraege.filter((d) => d.id === p.wert || istWaehlbar(p.verwendung, d));
  const treffer = sucheDokumente(waehlbar, p.suche);
  const passende = sortiertPassende(p.verwendung, treffer.filter((d) => istPassend(p.verwendung, d, p.kontext)));
  const dabei = new Set(passende.map((d) => d.id));
  const rest = treffer.filter((d) => !dabei.has(d.id)).sort(neuesteZuerst);

  const zeilen = (f: Fassungen<DokumentEintrag>): AuswahlZeile[] => {
    const { neueste, aeltere } = f;
    const kopf: AuswahlZeile = { art: "dokument", schluessel: neueste.id, eintrag: neueste, eingerueckt: false };
    if (aeltere.length === 0) return [kopf];
    const offen = p.offen.has(neueste.id) || aeltere.some((d) => d.id === p.wert);
    return [
      kopf,
      { art: "fassungen", schluessel: `fassungen-${neueste.id}`, zu: neueste.id, anzahl: aeltere.length, offen },
      ...(offen ? aeltere.map((d) => ({ art: "dokument" as const, schluessel: d.id, eintrag: d, eingerueckt: true })) : []),
    ];
  };

  const gruppen: AuswahlGruppe[] = passende.length ? [{ schluessel: "passend", titel: rest.length ? "Passend" : null, zeilen: gruppiereFassungen(passende).flatMap(zeilen) }] : [];
  if (rest.length === 0) return gruppen;
  const restFassungen = gruppiereFassungen(rest);
  // Beim Suchen steht alles offen da; ohne Passendes gibt es nichts zu verstecken.
  if (passende.length > 0 && !p.alle && !p.suche.trim() && !rest.some((d) => d.id === p.wert)) {
    return [...gruppen, { schluessel: "weitere", titel: null, zeilen: [{ art: "weitere", schluessel: "weitere", anzahl: rest.length }] }];
  }
  for (const kategorie of Object.keys(KATEGORIE_BEZEICHNUNG)) {
    const inhalt = restFassungen.filter((f) => f.neueste.kategorie === kategorie);
    if (inhalt.length) gruppen.push({ schluessel: kategorie, titel: KATEGORIE_BEZEICHNUNG[kategorie], zeilen: inhalt.flatMap(zeilen) });
  }
  return gruppen;
}
