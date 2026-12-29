import { describe, expect, it } from "vitest";
import { EINHEIT_SEITE, waehleEinheitReiter } from "./einheit-reiter";
import { MV_SEITE } from "./mietverhaeltnis-reiter";
import { OBJEKT_SEITE, waehleObjektReiter } from "./objekt-reiter";
import { EIGENE_SEITEN, FRUEHERE_REITER, REITER_SCHEMA, reiterText, reiterVon, type ReiterSeite } from "./reiter";

const SEITEN: ReiterSeite[] = ["wohnobjekt", "wohnung", "mietverhaeltnis"];
const texte = (s: ReiterSeite) => reiterVon(s).map((r) => reiterText(r).text);

/** Weg einer Adresse „?reiter=…#…“ an der Seite: zuerst der Server, dann im Browser der Anker. */
function ziel(seite: ReiterSeite, adresse: string): string {
  const u = new URL(adresse, "http://x");
  const suche = Object.fromEntries(u.searchParams);
  const s = seite === "wohnobjekt" ? OBJEKT_SEITE : seite === "wohnung" ? EINHEIT_SEITE : MV_SEITE;
  const wahl =
    seite === "wohnobjekt"
      ? waehleObjektReiter(suche.reiter, { gefaltet: false, eintraege: true, formular: suche.formular })
      : seite === "wohnung"
        ? waehleEinheitReiter(suche.reiter, { kauf: false, formular: suche.formular })
        : MV_SEITE.waehle(suche.reiter, { formular: suche.formular });
  let hier = adresse;
  let anker = u.hash;
  if (wahl.umleiten) {
    hier = (s as typeof MV_SEITE).umleitung("x", suche, wahl as ReturnType<typeof MV_SEITE.waehle>);
    // Nennt die Weiterleitung keinen Anker, behält der Browser den alten.
    anker = new URL(hier, "http://x").hash || anker;
    if (!hier.includes("#")) hier += anker;
  }
  return (s as typeof MV_SEITE).ankerHref("x", anker, wahl.reiter as Parameters<typeof MV_SEITE.ankerHref>[2]) ?? hier;
}

describe("Gemeinsames Schema der Reiter", () => {
  it("dieselben Namen in derselben Reihenfolge", () => {
    expect(texte("wohnobjekt")).toEqual(["Übersicht", "Einheiten", "Geld", "Dokumente & Post", "Vorgänge", "Zähler"]);
    expect(texte("wohnung")).toEqual(["Übersicht", "Vermietung", "Geld", "Dokumente & Post", "Vorgänge", "Zähler", "Exposé", "Kauf"]);
    expect(texte("mietverhaeltnis")).toEqual(["Übersicht", "Vertrag", "Geld", "Dokumente & Post", "Vorgänge"]);
    // Die ersten fünf stehen überall an derselben Stelle, der zweite nennt das Thema der Seite.
    for (const s of SEITEN) expect(reiterVon(s).slice(0, 5).filter((_, i) => i !== 1), s).toEqual(["uebersicht", "geld", "dokumente", "vorgaenge"]);
    expect(EIGENE_SEITEN).toEqual(["rechner", "vorschlaege", "zustand", "besichtigung", "unterlagen"]);
  });

  it("jede Id gibt es einmal; der kurze Name ist der Anfang des ganzen", () => {
    expect(new Set(REITER_SCHEMA.map((r) => r.id)).size).toBe(REITER_SCHEMA.length);
    for (const r of REITER_SCHEMA) {
      const { text, kurz } = reiterText(r.id);
      expect(text.startsWith(kurz ?? text), r.id).toBe(true);
      // Am Handy passen die ersten vier nur nebeneinander, wenn die Namen kurz sind (Befund F3).
      expect((kurz ?? text).length, r.id).toBeLessThanOrEqual(12);
    }
  });

  it("eine frühere Id ist keine geltende: sonst griffe die Weiterleitung nie oder immer", () => {
    for (const s of SEITEN) for (const alt of Object.keys(FRUEHERE_REITER[s])) expect(reiterVon(s) as readonly string[], `${s} ${alt}`).not.toContain(alt);
  });
});

describe("Alte Adressen führen weiter", () => {
  const O = "/wohnobjekte/x";
  const W = "/wohnungen/x";
  const M = "/mietverhaeltnisse/x";
  it.each<[ReiterSeite, string, string]>([
    // Wohnobjekt bis 0.2.126
    ["wohnobjekt", O, O],
    ["wohnobjekt", `${O}?reiter=uebersicht`, `${O}?reiter=uebersicht`],
    ["wohnobjekt", `${O}?reiter=einheiten`, `${O}?reiter=einheiten`],
    ["wohnobjekt", `${O}?reiter=einheiten#einheiten`, `${O}?reiter=einheiten#einheiten`],
    ["wohnobjekt", `${O}?reiter=einheiten#zaehler`, `${O}?reiter=zaehler#zaehler`],
    ["wohnobjekt", `${O}?reiter=dokumente#dokumente`, `${O}?reiter=dokumente#dokumente`],
    ["wohnobjekt", `${O}?reiter=geld#buchungen`, `${O}?reiter=geld#buchungen`],
    ["wohnobjekt", `${O}?reiter=geld#verbrauchserfassung`, `${O}?reiter=geld#verbrauchserfassung`],
    ["wohnobjekt", `${O}?reiter=geld#vertraege`, `${O}?reiter=vorgaenge#vertraege`],
    ["wohnobjekt", `${O}?reiter=vorgaenge#schaeden`, `${O}?reiter=vorgaenge#schaeden`],
    ["wohnobjekt", `${O}?reiter=vorgaenge#aufgaben`, `${O}?reiter=vorgaenge#aufgaben`],
    ["wohnobjekt", `${O}?reiter=vorgaenge#aufgabe-a1`, `${O}?reiter=vorgaenge#aufgabe-a1`],
    ["wohnobjekt", `${O}?reiter=vorgaenge#emails`, `${O}?reiter=dokumente#emails`],
    ["wohnobjekt", `${O}?reiter=einheiten&formular=zaehlerstand-neu.z1`, `${O}?formular=zaehlerstand-neu.z1&reiter=zaehler#zaehler`],
    ["wohnobjekt", `${O}?reiter=geld&formular=vertrag:v1`, `${O}?formular=vertrag%3Av1&reiter=vorgaenge#vertraege`],
    ["wohnobjekt", `${O}?reiter=geld&formular=buchung:b1`, `${O}?reiter=geld&formular=buchung:b1`],
    ["wohnobjekt", `${O}#wohnungen-titel`, `${O}?reiter=einheiten#einheiten`],
    ["wohnobjekt", `${O}#darlehen-d1`, `${O}?reiter=geld#darlehen-d1`],
    // Einheit bis 0.2.126
    ["wohnung", `${W}?reiter=ueberblick`, W],
    ["wohnung", `${W}?reiter=ueberblick#aufgaben`, `${W}?reiter=vorgaenge#aufgaben`],
    ["wohnung", `${W}?reiter=ueberblick#aufgabe-a1`, `${W}?reiter=vorgaenge#aufgabe-a1`],
    ["wohnung", `${W}?reiter=ueberblick#kauf`, `${W}#kauf`],
    ["wohnung", `${W}?reiter=ueberblick&formular=aufgabe:a1`, `${W}?formular=aufgabe%3Aa1&reiter=vorgaenge#aufgaben`],
    ["wohnung", `${W}?reiter=ueberblick&formular=vertrag-neu`, `${W}?formular=vertrag-neu&reiter=vorgaenge#vertraege`],
    ["wohnung", `${W}?reiter=ueberblick&formular=anfahrt-neu`, `${W}?formular=anfahrt-neu`],
    ["wohnung", `${W}?reiter=kauf`, `${W}#kauf`],
    ["wohnung", `${W}?reiter=mietverhaeltnisse`, `${W}?reiter=vermietung`],
    ["wohnung", `${W}?reiter=mietverhaeltnisse#uebergaben`, `${W}?reiter=vermietung#uebergaben`],
    ["wohnung", `${W}?reiter=mietverhaeltnisse&formular=neuvermietung-neu`, `${W}?formular=neuvermietung-neu&reiter=vermietung#interessenten`],
    ["wohnung", `${W}?reiter=finanzen`, `${W}?reiter=geld`],
    ["wohnung", `${W}?reiter=finanzen#buchungen`, `${W}?reiter=geld#buchungen`],
    ["wohnung", `${W}?reiter=finanzen#abrechnungen`, `${W}?reiter=geld#abrechnungen`],
    ["wohnung", `${W}?reiter=finanzen#abschreibung-w1`, `${W}?reiter=geld#abschreibung-w1`],
    ["wohnung", `${W}?reiter=dokumente`, `${W}?reiter=dokumente`],
    ["wohnung", `${W}?reiter=dokumente#dokumente`, `${W}?reiter=dokumente#dokumente`],
    ["wohnung", `${W}?reiter=dokumente#emails`, `${W}?reiter=dokumente#emails`],
    ["wohnung", `${W}?reiter=dokumente#zaehler`, `${W}?reiter=zaehler#zaehler`],
    ["wohnung", `${W}?reiter=dokumente&formular=zaehler-neu`, `${W}?formular=zaehler-neu&reiter=zaehler#zaehler`],
    ["wohnung", `${W}?reiter=expose`, `${W}?reiter=expose`],
    // Einheit bis 0.2.62
    ["wohnung", `${W}?reiter=abrechnungen`, `${W}?reiter=geld#abrechnungen`],
    ["wohnung", `${W}?reiter=aufgaben`, `${W}?reiter=vorgaenge#aufgaben`],
    ["wohnung", `${W}?reiter=zaehler`, `${W}?reiter=zaehler`],
    ["wohnung", `${W}?reiter=emails`, `${W}?reiter=dokumente#emails`],
    // Mietverhältnis bis 0.2.126
    ["mietverhaeltnis", `${M}?reiter=abrechnungen`, `${M}?reiter=geld#abrechnungen`],
    ["mietverhaeltnis", `${M}?reiter=abrechnungen#abrechnungen`, `${M}?reiter=geld#abrechnungen`],
    ...["mietkonto", "mahnungen", "miete", "mietanpassung", "kaution", "bankverbindung"].map((a): [ReiterSeite, string, string] => ["mietverhaeltnis", `${M}?reiter=geld#${a}`, `${M}?reiter=geld#${a}`]),
    ...["mietvertrag", "kuendigung", "uebergaben", "wohnungsgeber"].map((a): [ReiterSeite, string, string] => ["mietverhaeltnis", `${M}?reiter=vertrag#${a}`, `${M}?reiter=vertrag#${a}`]),
    ...["dokumente", "emails", "gesendet"].map((a): [ReiterSeite, string, string] => ["mietverhaeltnis", `${M}?reiter=dokumente#${a}`, `${M}?reiter=dokumente#${a}`]),
    ...["schaeden", "aufgaben", "aufgabe-a1"].map((a): [ReiterSeite, string, string] => ["mietverhaeltnis", `${M}?reiter=vorgaenge#${a}`, `${M}?reiter=vorgaenge#${a}`]),
  ])("%s: %s → %s", (seite, alt, neu) => {
    expect(ziel(seite, alt)).toBe(neu);
    // Am Ziel bleibt es dabei.
    expect(ziel(seite, neu)).toBe(neu);
  });
});
