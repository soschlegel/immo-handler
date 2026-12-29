// Thema „Überschuss und Rendite“ (Paket „auswertungen“). Reine Funktion.
//
// Regeln:
// 1. Überschuss = gezählte Einnahmen − gezählte Ausgaben nach Zahlung, einschließlich Zinsen und Tilgung (was übrig bleibt). Das ist der
//    Saldo der Buchungsliste, vermindert um Ausgaben für Zeiten der Selbstnutzung (`bewegungen.ts`).
// 2. Die Summe der Orte ergibt die Gesamtsumme. Ein Ort erscheint, wenn er im Zeitraum Buchungen hat oder eine Einheit ist.
// 3. Kennzahlen: `kennzahlen.ts`; am Bereich „am Objekt“ gibt es keine.

import { renditeBasis, kaltmieteJeQm, leerstand, rendite } from "./kennzahlen";
import { summe, type Gezaehlt } from "./bewegungen";
import type { EinheitStamm, Kennzahl, Rahmen, Summe, UeberschussDaten, UeberschussJahr, UeberschussOrt } from "./typen";

function summen(liste: readonly Gezaehlt[]): Summe {
  const einnahmenCent = summe(liste, (b) => (b.art === "EINNAHME" ? b.cent : 0));
  const ausgabenCent = summe(liste, (b) => (b.art === "AUSGABE" ? b.cent : 0));
  return { einnahmenCent, ausgabenCent, ueberschussCent: einnahmenCent - ausgabenCent };
}

/** Kaufpreise mit dem Anteil des Eigentümers, damit Zähler und Nenner der Rendite zusammenpassen */
const mitAnteil = (e: EinheitStamm, r: Rahmen): EinheitStamm => (e.kaufpreisCent === null ? e : { ...e, kaufpreisCent: r.teil(e.kaufpreisCent, { wohnungId: e.id, wohnobjektId: null }) });

function jahrVon(jahr: number, liste: readonly Gezaehlt[], einheiten: readonly EinheitStamm[], heute: Date): UeberschussJahr {
  const s = summen(liste);
  const zinsenCent = summe(liste, (b) => (b.kategorie === "DARLEHENSZINSEN" ? b.cent : 0));
  const tilgungCent = summe(liste, (b) => (b.kategorie === "TILGUNG" ? b.cent : 0));
  const kaltmieteCent = summe(liste, (b) => (b.kategorie === "MIETE" ? b.cent : 0));
  const basis = renditeBasis(einheiten, jahr, heute, new Set(liste.filter((b) => b.kategorie === "MIETE").map((b) => b.ortId)));
  const leer = leerstand(einheiten, jahr, heute);
  return {
    jahr,
    ...s,
    zinsenCent,
    tilgungCent,
    selbstnutzungCent: summe(liste, (b) => b.entfallenCent),
    kaltmieteCent,
    bruttorenditeBp: rendite(kaltmieteCent, basis, liste.length > 0),
    nettorenditeBp: rendite(s.ueberschussCent + zinsenCent + tilgungCent, basis, liste.length > 0),
    leerstandBp: leer.bp,
    leerstandTage: leer.tage,
    kaltmieteJeQmCent: kaltmieteJeQm(einheiten, jahr, heute),
  };
}

export function rechneUeberschuss(jahre: readonly number[], gezaehlt: readonly Gezaehlt[], r: Rahmen): UeberschussDaten {
  const einheiten = r.einheiten.filter((e) => r.gewaehlteEinheiten.has(e.id)).map((e) => mitAnteil(e, r));
  const jeJahr = (liste: readonly Gezaehlt[], eigene: readonly EinheitStamm[]) => jahre.map((j) => jahrVon(j, liste.filter((b) => b.jahr === j), eigene, r.heute));
  const orte: UeberschussOrt[] = einheiten.map((e) => {
    const liste = gezaehlt.filter((b) => b.ortArt === "wohnung" && b.ortId === e.id);
    return { art: "wohnung", id: e.id, titel: e.titel, gesamt: summen(liste), jahre: jeJahr(liste, [e]) };
  });
  const keine: Kennzahl = { wert: null, fehlt: ["Kennzahlen gibt es nur je Einheit und für die Summe."] };
  for (const o of r.objekte) {
    const liste = gezaehlt.filter((b) => b.ortArt === "wohnobjekt" && b.ortId === o.id);
    if (liste.length === 0) continue;
    orte.push({
      art: "wohnobjekt",
      id: o.id,
      titel: `${o.name} (am Objekt)`,
      gesamt: summen(liste),
      jahre: jeJahr(liste, []).map((j) => ({ ...j, bruttorenditeBp: keine, nettorenditeBp: keine, leerstandBp: keine, kaltmieteJeQmCent: keine })),
    });
  }
  return {
    jahre: jeJahr(gezaehlt, einheiten),
    gesamt: { ...summen(gezaehlt), selbstnutzungCent: summe(gezaehlt, (b) => b.entfallenCent) },
    monate: jahre.length === 1 ? Array.from({ length: 12 }, (_, monat) => ({ monat, ...summen(gezaehlt.filter((b) => b.monat === monat)) })) : null,
    orte,
  };
}
