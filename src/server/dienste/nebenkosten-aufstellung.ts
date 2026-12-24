// Aufstellung im Schreiben zur Nebenkostenabrechnung aus dem Stand der Abrechnung (Pakete „nebenkosten“ und „schreiben2“): reine
// Umformung, ohne Datenbank. Rechenregeln und Texte je Posten: `src/lib/nebenkosten/aufstellung.ts`.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { aufstellungsTabelle } from "@/lib/nebenkosten/aufstellung-spalten";
import { istHeizOderWarmwasser, type Aufteilung } from "@/lib/nebenkosten/kostenarten";
import { VORAUSZAHLUNG_GRUNDLAGE_TEXT, type VorauszahlungGrundlage } from "@/lib/nebenkosten/ergebnis";
import { SCHLUESSEL_TEXT, schluesselErlaeuterung, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { ganzesJahr, genannterZeitraum, istTeilMietzeit, mietsacheZeile, vonBis } from "@/lib/nebenkosten/schreiben";
import { mietsacheWort } from "@/lib/nutzung";
import type { AufstellungsDaten } from "@/server/nebenkosten/pdf";
import type { NebenkostenStand } from "./nebenkosten-stand";

const STEUER_TEXT = { HAUSHALTSNAHE_DIENSTLEISTUNG: "haushaltsnahe Dienstleistung", HANDWERKERLEISTUNG: "Handwerkerleistung" } as const;

const AUFTEILUNG_ERKLAERUNG: Record<Aufteilung, string> = {
  ZAEHLER: "nach Zählerständen zu Beginn und Ende Ihrer Mietzeit",
  GRADTAGE:
    "nach Gradtagen, dem üblichen Wärmebedarf der Monate (§ 9b Heizkostenverordnung; Januar 170, Februar 150, März 130, April 80, Mai 40, Juni bis August zusammen 40, September 30, Oktober 80, November 120, Dezember 160 von 1.000)",
  TAGE: "nach Tagen Ihrer Mietzeit",
  GANZ: "ganz, weil die Kosten nur Ihre Mietzeit betreffen",
};

/** Titel der Erläuterung, wo der Name des Schlüssels allein nicht genügt. */
const SCHLUESSEL_TITEL: Partial<Record<Umlageschluessel, string>> = { HAUSVERWALTUNG: "Hausverwaltung", DIREKT: "Direkt zugeordnet", ANTEIL: "Anteil" };

/** Angaben aus dem Dialog, die nur im Schreiben stehen. */
export interface AufstellungsAngaben {
  /** Fläche laut Messdienst in Hundertstel m², wenn sie von der Wohnfläche abweicht */
  messdienstFlaeche?: number | null;
  co2Stufe?: number | null;
}

const qm = (hundertstel: number) => `${(hundertstel / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
const prozent = (p: string) => `${p.replace(/\.0+$/, "").replace(".", ",")} %`;

function erlaeuterungen(stand: NebenkostenStand, posten: NebenkostenStand["posten"], angaben: AufstellungsAngaben): { titel: string; text: string }[] {
  const a = stand.abrechnung;
  const art = stand.wohnung.art;
  const aus: { titel: string; text: string }[] = [];
  const schluessel = [...new Set(posten.map((p) => p.umlageschluessel).filter((x): x is Umlageschluessel => !!x))];
  const eigene = stand.wohnung.wohnflaecheQm ? Math.round(stand.wohnung.wohnflaecheQm * 100) : null;
  const flaechen = schluessel.includes("WOHNFLAECHE");
  const abweichend = angaben.messdienstFlaeche && angaben.messdienstFlaeche !== eigene ? angaben.messdienstFlaeche : null;
  if (flaechen || abweichend) {
    aus.push({
      titel: art === "STELLPLATZ" ? "Fläche" : "Wohnfläche",
      text: [
        flaechen ? schluesselErlaeuterung("WOHNFLAECHE", art) : null,
        eigene ? `Angesetzt sind ${qm(eigene)}.` : null,
        abweichend ? `Der Messdienst rechnet in seiner Abrechnung mit ${qm(abweichend)}; für die Kosten aus seiner Abrechnung gilt diese Fläche.` : null,
      ].filter(Boolean).join(" "),
    });
  }
  for (const x of schluessel) if (x !== "WOHNFLAECHE") aus.push({ titel: SCHLUESSEL_TITEL[x] ?? SCHLUESSEL_TEXT[x], text: schluesselErlaeuterung(x, art) });

  if (istTeilMietzeit(stand.kostenzeitraum, stand.mietzeit)) {
    const teile = (["ZAEHLER", "GRADTAGE", "GANZ", "TAGE"] as const).flatMap((x) => {
      const namen = posten.filter((p) => (p.aufteilungImSchreiben ?? "TAGE") === x).map((p) => p.bezeichnung);
      return namen.length ? [{ titel: "Mieterwechsel", text: `Aufgeteilt ${AUFTEILUNG_ERKLAERUNG[x]}: ${namen.join(", ")}.` }] : [];
    });
    aus.push(...teile);
  }

  const heiz = posten.filter((p) => istHeizOderWarmwasser(p.kostenart));
  if (heiz.length && a.messdienst) {
    const jahr = heiz.every((p) => p.zeile?.einheitCent != null) ? heiz.reduce((s, p) => s + p.zeile!.einheitCent!, 0) : null;
    const mieter = heiz.reduce((s, p) => s + p.betragCent, 0);
    aus.push({
      titel: "Abrechnung des Messdienstes",
      text: `Heizung und Warmwasser rechnet ${a.messdienst} ab. ${jahr !== null && jahr !== mieter ? `Für ${mietsacheWort(art, "akkusativ")} sind es im ganzen Abrechnungszeitraum ${euroText(jahr)}; auf Ihre Mietzeit entfallen davon ${euroText(mieter)}.` : `Auf Sie entfallen ${euroText(mieter)}.`}`,
    });
  }

  if (a.co2KostenCent !== null && a.co2KostenCent !== undefined) {
    const co2 = a.co2AnteilVermieterCent ?? 0;
    const stufe = angaben.co2Stufe ? ` Einstufung nach dem CO2-Kostenaufteilungsgesetz: Stufe ${angaben.co2Stufe} von 10.` : "";
    aus.push({
      titel: "CO2-Kosten",
      text: `CO2-Kosten ${mietsacheWort(art, "ihr")} laut Heizkostenabrechnung${a.messdienst ? ` (${a.messdienst})` : ""}: ${euroText(a.co2KostenCent)}.${stufe} ${
        co2 ? `Davon trägt der Vermieter ${a.co2AnteilVermieterProzent ? `${prozent(String(a.co2AnteilVermieterProzent))} = ` : ""}${euroText(co2)}; dieser Betrag ist oben von Ihren Kosten abgezogen.` : "Ein Anteil des Vermieters ist nicht abgezogen."
      }`,
    });
  }
  aus.push({ titel: "Rundung", text: "Die Beträge sind auf ganze Cent gerundet; Restcent werden so verteilt, dass die Teile zusammen genau die Gesamtkosten ergeben." });
  return aus;
}

/** Aufstellung aus dem Stand (reine Umformung). */
export function aufstellungAus(stand: NebenkostenStand, angaben: AufstellungsAngaben = {}): AufstellungsDaten {
  const a = stand.abrechnung;
  const posten = stand.posten.filter((p) => p.umlagefaehig && p.zeile);
  const teil = istTeilMietzeit(stand.kostenzeitraum, stand.mietzeit);
  const jahr = ganzesJahr(stand.kostenzeitraum);
  const tabelle = aufstellungsTabelle(posten.map((p) => p.zeile!), { art: stand.wohnung.art, teil, jahr });
  // Nie still abweichen: Nennt die Abrechnung andere umlagefähige Kosten als ihre Posten, steht die Differenz als Zeile da.
  const differenz = (a.umlagefaehigCent ?? 0) - posten.reduce((s, p) => s + p.betragCent, 0);
  if (differenz !== 0) {
    const n = tabelle.spalten.length;
    tabelle.zeilen.push([posten.length ? "Weitere Betriebskosten" : "Betriebskosten", ...Array<string>(n - 2).fill("–"), euroText(differenz)]);
  }
  const co2 = a.co2AnteilVermieterCent ?? 0;
  const abzuege: [string, string][] = [];
  if (co2) abzuege.push(["abzüglich Anteil des Vermieters an den CO2-Kosten", `− ${euroText(co2)}`]);
  const zusatz = a.vorauszahlungenText ?? (a.vorauszahlungGrundlage ? VORAUSZAHLUNG_GRUNDLAGE_TEXT[a.vorauszahlungGrundlage as VorauszahlungGrundlage] : null);
  abzuege.push([`abzüglich Ihrer Vorauszahlungen${zusatz && a.vorauszahlungGrundlage !== "EIGEN" ? ` (${zusatz})` : ""}`, `− ${euroText(a.vorauszahlungenCent ?? 0)}`]);
  const e = a.ergebnisCent ?? 0;
  const mieter = stand.mietverhaeltnis?.mieter.join(", ") ?? "";
  const personen = stand.personen && posten.some((p) => p.umlageschluessel === "PERSONEN") ? ` · ${stand.personen} ${stand.personen === 1 ? "Person" : "Personen"}` : "";
  return {
    titel: `Aufstellung der Betriebskosten ${vonBis(genannterZeitraum(stand.kostenzeitraum, stand.mietzeit))}`,
    unterzeilen: [
      `${mietsacheZeile({ art: stand.wohnung.art, bezeichnung: stand.wohnung.bezeichnung, ...stand.wohnung.anschrift }).replace(/^[^:]+: /, "")}${mieter ? ` · Mieter: ${mieter}` : ""}`,
      `Abrechnungszeitraum ${formatiereDatum(stand.kostenzeitraum.von)} bis ${formatiereDatum(stand.kostenzeitraum.bis)}${teil ? ` · Ihre Mietzeit darin: ${stand.mietzeitTage} Tage` : ""}${personen}`,
    ],
    tabelle,
    summe: ["Summe der Betriebskosten", euroText(a.umlagefaehigCent ?? 0)],
    abzuege,
    ergebnis: e > 0 ? ["Nachzahlung", euroText(e)] : e < 0 ? ["Guthaben", euroText(-e)] : ["Ergebnis", euroText(0)],
    erlaeuterungen: erlaeuterungen(stand, posten, angaben),
    vermerke: [...new Set(posten.filter((p) => p.aufteilungVermerk).map((p) => `${p.bezeichnung}: ${p.aufteilungVermerk}`))],
    anlage35a: posten.filter((p) => p.steuerermaessigung).map((p) => [p.bezeichnung, STEUER_TEXT[p.steuerermaessigung!], p.lohnanteilCent !== null ? euroText(p.lohnanteilCent) : "nicht ausgewiesen"]),
  };
}
