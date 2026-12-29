// Mustertext der App, Teil 1: Mietsache, Mietzeit, Miete, Mieterhöhung, Betriebskosten, Zahlung.
// Eigenständig formuliert, am Gesetz orientiert (BGB §§ 535 ff., BetrKV, HeizkostenV). Kein fremdes Formular.

import { formatiereEuro } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import { KOSTENARTEN as KOSTENARTEN_KURZ } from "@/lib/nebenkosten/kostenarten";
import { RAUM_TEXT } from "../angaben";
import { verweis, type Absatz, type Baustein, type Kontext } from "../vertrag";
import { UMLAGE_VERTRAGSTEXT } from "../umlage";
import { KOSTENARTEN } from "./betriebskosten";

const ART_TEXT = { WOHNUNG: "die Wohnung", EIGENTUMSWOHNUNG: "die Eigentumswohnung", HAUS: "das Haus" } as const;

/** Haus (Vorlage 1.1): mitvermieteter Teil des Grundstücks. */
function grundstueck(k: Kontext): Absatz {
  const h = k.a.haus;
  const flaeche = k.w.grundstueckFlaeche ? ` Das Grundstück ist etwa ${k.w.grundstueckFlaeche} m² groß.` : "";
  if (h.grundstueck === "TEIL") {
    return {
      text:
        `Vom Grundstück ist nur folgender Teil mitvermietet: ${k.t(h.grundstueckText, "mitvermieteter Teil des Grundstücks")}` +
        ` Den übrigen Teil darf der Mieter nur nutzen, soweit es für den Zugang zum Haus nötig ist.${flaeche}`,
    };
  }
  const ausnahme = h.grundstueckText.trim() ? ` Davon ausgenommen: ${h.grundstueckText.trim()}` : "";
  return { text: `Mitvermietet ist das Grundstück mit Garten, Zugängen und Zufahrt zur alleinigen Nutzung.${flaeche}${ausnahme}` };
}

export function mietsache(k: Kontext): Baustein {
  const m = k.a.mietsache;
  const art = m.art === "ANDERES" ? k.t(m.artText, "Art der Mietsache") : ART_TEXT[m.art];
  const lage = m.lage.trim() ? ` (${m.lage.trim()})` : "";
  const adresse = `${k.t(m.strasse, "Straße")}, ${k.t(m.plz, "PLZ")} ${k.t(m.ort, "Ort")}`;
  const absaetze: Absatz[] = [
    {
      // Heißt das Haus nur „Haus“ (Vorgabe beim selbstständigen Haus), entfällt der Name: nicht „das Haus „Haus““.
      text: k.haus
        ? `Vermietet wird zu Wohnzwecken ${art}${m.bezeichnung.trim().toLowerCase() === "haus" ? "" : ` „${k.t(m.bezeichnung, "Bezeichnung")}“`}${lage} auf dem Grundstück ${adresse}.`
        : `Vermietet wird zu Wohnzwecken ${art} „${k.t(m.bezeichnung, "Bezeichnung")}“${lage} im Haus ${adresse}.`,
    },
  ];
  if (k.haus) absaetze.push(grundstueck(k));
  const groesse = [
    k.w.wohnflaeche ? `Die Wohnfläche beträgt ${k.w.wohnflaeche} m².` : "",
    k.w.zimmer ? `${k.Einheit} hat ${k.w.zimmer} Zimmer.` : "",
  ].filter(Boolean);
  if (groesse.length) absaetze.push({ text: groesse.join(" ") });
  const raeume = m.raeume.filter((r) => r !== "SONSTIGES").map((r) => RAUM_TEXT[r]);
  const naeher = m.raeumeText.trim();
  if (raeume.length || naeher) {
    absaetze.push({
      text: "Zur Mietsache gehören:",
      liste: [...raeume, ...(naeher ? [naeher] : [])],
    });
  }
  if (m.art === "EIGENTUMSWOHNUNG") {
    absaetze.push({
      text:
        "Die Wohnung ist Sondereigentum in einer Wohnungseigentumsanlage. Gemeinschaftliche Flächen und Einrichtungen " +
        "darf der Mieter ihrer Bestimmung entsprechend mitbenutzen.",
    });
  }
  const schluessel = k.w.schluessel.filter((s) => s.art || s.anzahl !== null);
  absaetze.push(
    schluessel.length
      ? {
          text:
            "Der Mieter erhält folgende Schlüssel. Weitere Schlüssel lässt er nur mit Zustimmung des Vermieters und auf eigene Kosten anfertigen; " +
            "bei Ende des Mietverhältnisses gibt er alle Schlüssel zurück, auch selbst beschaffte.",
          tabelle: {
            spalten: [
              { titel: "Schlüssel", anteil: 4 },
              { titel: "Anzahl", anteil: 1, rechts: true },
            ],
            zeilen: schluessel.map((s, i) => [
              k.t(s.art, `Schlüsselart ${i + 1}`),
              s.anzahl === null ? k.t(null, `Anzahl ${s.art || i + 1}`) : String(s.anzahl),
            ]),
          },
        }
      : {
          text:
            "Die übergebenen Schlüssel werden bei der Übergabe schriftlich festgehalten. Weitere Schlüssel lässt der Mieter nur mit " +
            "Zustimmung des Vermieters und auf eigene Kosten anfertigen.",
        },
  );
  // Vorlage 1.7 (Paket „vertragrest“)
  absaetze.push({
    text:
      `Der Mieter bringt seinen Namen an Klingel, Briefkasten und ${k.haus ? "Haustür" : "Wohnungstür"} an und trägt die Kosten der Schilder. ` +
      `Gibt ${k.haus ? "der Vermieter" : "der Vermieter oder die Hausgemeinschaft"} eine einheitliche Ausführung vor, hält er sie ein.`,
  });
  absaetze.push({
    text: "Die Mietsache dient ausschließlich Wohnzwecken. Eine andere Nutzung bedarf der vorherigen Zustimmung des Vermieters.",
  });
  return { id: "mietsache", titel: "Mietsache", absaetze };
}

const BEFRISTUNG = {
  EIGENNUTZUNG:
    "die Räume als Wohnung für sich, für Angehörige seiner Familie oder seines Haushalts nutzen will (§ 575 Abs. 1 Satz 1 Nr. 1 BGB)",
  BAUMASSNAHME:
    "die Räume in zulässiger Weise beseitigen oder so wesentlich verändern oder instand setzen will, dass die Arbeiten " +
    "durch eine Fortsetzung des Mietverhältnisses erheblich erschwert würden (§ 575 Abs. 1 Satz 1 Nr. 2 BGB)",
  DIENSTWOHNUNG: "die Räume an eine Person vermieten will, die zur Dienstleistung verpflichtet ist (§ 575 Abs. 1 Satz 1 Nr. 3 BGB)",
} as const;

export function mietzeit(k: Kontext): Baustein {
  const z = k.a.mietzeit;
  const beginn = k.datum(k.w.beginn, "Mietbeginn");
  if (z.art === "ZEITMIETVERTRAG") {
    const grund = z.grund ? BEFRISTUNG[z.grund] : k.t(null, "Befristungsgrund");
    return {
      id: "mietzeit",
      titel: "Mietzeit (Zeitmietvertrag)",
      absaetze: [
        { text: `Das Mietverhältnis beginnt am ${beginn} und endet am ${k.datum(k.w.ende, "Mietende")}, ohne dass es einer Kündigung bedarf.` },
        { text: `Das Mietverhältnis ist befristet, weil der Vermieter nach Ablauf der Mietzeit ${grund}. Konkret: ${k.t(z.grundText, "Beschreibung des Befristungsgrunds")}` },
        {
          text:
            "Der Mieter kann frühestens vier Monate vor Ablauf der Mietzeit verlangen, dass der Vermieter ihm binnen eines Monats " +
            "mitteilt, ob der Befristungsgrund noch besteht. Verzögert sich der Grund oder entfällt er, gelten § 575 Abs. 2 und 3 BGB.",
        },
        {
          text: "Während der Mietzeit ist die ordentliche Kündigung beiderseits ausgeschlossen. Das Recht zur außerordentlichen Kündigung bleibt unberührt.",
        },
      ],
    };
  }
  const absaetze: Absatz[] = [
    { text: `Das Mietverhältnis beginnt am ${beginn} und läuft auf unbestimmte Zeit.` },
    {
      text:
        "Jede Partei kann das Mietverhältnis nach den gesetzlichen Vorschriften kündigen. Die Kündigung bedarf der schriftlichen " +
        "Form (§ 568 Abs. 1 BGB). Die Fristen richten sich nach § 573c BGB; der Vermieter braucht für die ordentliche Kündigung " +
        "ein berechtigtes Interesse (§ 573 BGB).",
    },
    {
      // § 573c Abs. 1 BGB, nachgelesen am 26.12.2026; gleiche Regel wie src/lib/kuendigung/frist.ts (Regeln 1 und 2). Nur Wiedergabe.
      text:
        "Die gesetzlichen Fristen lauten derzeit (§ 573c Abs. 1 BGB): Die ordentliche Kündigung ist spätestens am dritten Werktag " +
        "eines Kalendermonats zum Ablauf des übernächsten Monats zulässig. Für den Vermieter verlängert sich die Frist fünf und acht " +
        "Jahre nach der Überlassung des Wohnraums um jeweils drei Monate, also auf sechs und dann auf neun Monate; für den Mieter " +
        "bleibt es bei der Grundfrist. Diese Angaben geben das Gesetz wieder und treffen keine eigene Regelung.",
    },
  ];
  if (z.verzicht) {
    absaetze.push({
      text:
        `Beide Parteien verzichten bis zum ${k.datum(k.w.verzichtBis, "Ende des Kündigungsverzichts")} auf ihr Recht zur ordentlichen ` +
        "Kündigung. Eine ordentliche Kündigung kann frühestens zu diesem Tag wirksam werden; sie darf unter Einhaltung der " +
        "gesetzlichen Frist schon vorher erklärt werden. Das Recht zur außerordentlichen Kündigung bleibt unberührt.",
    });
  }
  return { id: "mietzeit", titel: "Mietzeit und Kündigung", absaetze };
}

/** Monatliche Beträge als Tabelle (Grundmiete, Betriebskosten, ggf. Heizkosten, Summe). */
function betragsTabelle(k: Kontext) {
  const b = k.a.betriebskosten;
  const zeilen: string[][] = [["Grundmiete (Nettokaltmiete)", k.euro(k.w.grundmiete, "Grundmiete")]];
  const bkText = b.art === "PAUSCHALE" ? "Betriebskostenpauschale" : "Vorauszahlung auf die Betriebskosten";
  zeilen.push([bkText, k.euro(k.w.bkBetrag, "Betriebskosten")]);
  if (b.heizung === "GETRENNT") zeilen.push(["Vorauszahlung auf Heiz- und Warmwasserkosten", k.euro(k.w.heizBetrag, "Heizkosten")]);
  const teile = [k.w.grundmiete, k.w.bkBetrag, ...(b.heizung === "GETRENNT" ? [k.w.heizBetrag] : [])];
  if (teile.every((x) => x !== null)) {
    zeilen.push(["Monatlich insgesamt", formatiereEuro(teile.reduce<number>((s, x) => s + (x as number), 0))]);
  }
  return { spalten: [{ titel: "Monatlich", anteil: 4 }, { titel: "Betrag", anteil: 1.4, rechts: true }], zeilen };
}

const AUSNAHME_TEXT = {
  /** „{einheit}“ wird durch „Die Wohnung“ bzw. „Das Haus“ ersetzt */
  NEUBAU: "{einheit} wurde nach dem 1. Oktober 2014 erstmals genutzt und vermietet (§ 556f Satz 1 BGB).",
  UMFASSENDE_MODERNISIERUNG: "Es handelt sich um die erste Vermietung nach einer umfassenden Modernisierung (§ 556f Satz 2 BGB).",
  MODERNISIERUNG: "In den letzten drei Jahren vor Beginn des Mietverhältnisses wurden Modernisierungsmaßnahmen durchgeführt (§ 556e Abs. 2 BGB).",
} as const;

export function miete(k: Kontext): Baustein {
  const m = k.a.miete;
  const absaetze: Absatz[] = [
    { text: `Die monatliche Grundmiete (Nettokaltmiete) beträgt ${k.euro(k.w.grundmiete, "Grundmiete")}.` },
    { text: `Hinzu kommen die Betriebskosten nach ${verweis("betriebskosten")}. Monatlich zu zahlen sind:`, tabelle: betragsTabelle(k) },
  ];
  if (m.erhoehung === "STAFFEL") {
    absaetze.push({ text: `Die Grundmiete ändert sich nach ${verweis("staffel")}. Im Übrigen gelten für Mietänderungen die gesetzlichen Vorschriften.` });
  } else if (m.erhoehung === "INDEX") {
    absaetze.push({ text: `Die Grundmiete ändert sich nach ${verweis("index")}. Im Übrigen gelten für Mietänderungen die gesetzlichen Vorschriften.` });
  } else {
    absaetze.push({ text: "Mietänderungen richten sich nach den gesetzlichen Vorschriften, insbesondere nach §§ 558 bis 560 BGB." });
  }
  if (m.bremse !== "KEINE_ANGABE") {
    const angabe =
      m.bremse === "VORMIETE"
        ? `Die Miete des vorherigen Mieters betrug ein Jahr vor dem Ende des Vormietverhältnisses monatlich ${k.euro(k.w.vormiete, "Vormiete")} (§ 556e Abs. 1 BGB).`
        : m.ausnahme
          ? AUSNAHME_TEXT[m.ausnahme].replace("{einheit}", k.Einheit)
          : k.t(null, "Ausnahme von der Mietpreisbremse");
    const zusatz = m.bremseText.trim() ? ` ${m.bremseText.trim()}` : "";
    absaetze.push({
      text: `Der Vermieter hat dem Mieter vor Abschluss dieses Vertrags nach § 556g Abs. 1a BGB in Textform Folgendes mitgeteilt: ${angabe}${zusatz}`,
    });
  }
  return { id: "miete", titel: "Miete", absaetze };
}

export function staffel(k: Kontext): Baustein | null {
  if (k.a.miete.erhoehung !== "STAFFEL") return null;
  return {
    id: "staffel",
    titel: "Staffelmiete",
    absaetze: [
      {
        text: "Die monatliche Grundmiete beträgt nach § 557a BGB ab den folgenden Tagen:",
        tabelle: {
          spalten: [
            { titel: "ab", anteil: 2 },
            { titel: "Grundmiete monatlich", anteil: 3, rechts: true },
          ],
          zeilen: k.w.staffeln.map((s, i) => [k.datum(s.ab, `Datum der Staffel ${i + 1}`), k.euro(s.betrag, `Betrag der Staffel ${i + 1}`)]),
        },
      },
      {
        text:
          "Solange die Staffelmiete gilt, sind Mieterhöhungen nach §§ 558 bis 559b BGB ausgeschlossen. Änderungen der Betriebskosten " +
          "nach § 560 BGB bleiben möglich. Nach der letzten Staffel gelten die gesetzlichen Vorschriften.",
      },
    ],
  };
}

export function index(k: Kontext): Baustein | null {
  if (k.a.miete.erhoehung !== "INDEX") return null;
  return {
    id: "index",
    titel: "Indexmiete",
    absaetze: [
      {
        text:
          "Die Grundmiete richtet sich nach dem vom Statistischen Bundesamt ermittelten Verbraucherpreisindex für Deutschland " +
          "(§ 557b BGB). Ausgangswert ist der Index für den Monat, in dem das Mietverhältnis beginnt, nach einer Änderung der " +
          "Index für den Monat, auf dem die letzte Änderung beruht.",
      },
      {
        text:
          "Ändert sich der Index, kann jede Partei durch Erklärung in Textform eine entsprechende Änderung der Grundmiete " +
          "verlangen. Die Erklärung nennt die Änderung des Index und die neue Miete oder den Änderungsbetrag. Die geänderte " +
          "Miete ist ab Beginn des übernächsten Monats nach Zugang der Erklärung zu zahlen.",
      },
      {
        text:
          "Die Grundmiete bleibt jeweils mindestens ein Jahr unverändert; Änderungen nach §§ 559 bis 560 BGB bleiben davon " +
          "unberührt. Eine Erhöhung nach § 558 BGB ist ausgeschlossen, eine nach § 559 BGB nur für Maßnahmen, die der " +
          "Vermieter nicht zu vertreten hat (§ 557b Abs. 2 BGB).",
      },
    ],
  };
}

/** Umlageschlüssel (Vorlage 1.4 für WEG und je Kostenart; sonst der Text bis 1.3). Rechtsstand und Fundstellen: ../umlage.ts. */
function umlage(k: Kontext): Absatz[] {
  const b = k.a.betriebskosten;
  const direkt = b.heizung === "MIETER_DIREKT";
  const waerme = direkt
    ? ""
    : " Die Kosten von Heizung und Warmwasser werden nach der Heizkostenverordnung verteilt, also zu mindestens 50 und höchstens 70 Prozent nach dem erfassten Verbrauch und im Übrigen nach der Wohnfläche.";
  const ausnahmen = [...b.jeKostenart].sort((x, y) => x.nr - y.nr).filter((x) => x.nr !== 17 || b.sonstige.trim());
  if (b.schluessel !== "WEG" && ausnahmen.length === 0) {
    const schluessel =
      b.schluessel === "MITEIGENTUM"
        ? "nach dem Verhältnis der Miteigentumsanteile, wie es für die Wohnungseigentümergemeinschaft gilt (§ 556a Abs. 3 BGB)"
        : "nach dem Anteil der Wohnfläche (§ 556a Abs. 1 BGB)";
    return [{ text: `Die Betriebskosten werden ${schluessel} umgelegt, soweit sie nicht nach erfasstem Verbrauch oder erfasster Verursachung abgerechnet werden.${waerme}` }];
  }
  const grundregel = {
    WEG:
      "nach dem Maßstab umgelegt, der für die Verteilung zwischen den Wohnungseigentümern jeweils gilt; ändert die Gemeinschaft ihn, gilt " +
      "der geänderte Maßstab. Widerspricht er billigem Ermessen, ist der Anteil der Wohnfläche maßgeblich (§ 556a Abs. 3 BGB)",
    MITEIGENTUM: "nach dem Verhältnis der Miteigentumsanteile umgelegt, wie es für die Wohnungseigentümergemeinschaft gilt",
    WOHNFLAECHE: "nach dem Anteil der Wohnfläche umgelegt",
  }[b.schluessel];
  // In der WEG geht deren Maßstab auch dem Verbrauch vor (§ 556a Abs. 3 BGB: „abweichend von Absatz 1“).
  const verbrauch = b.schluessel === "WEG" ? "" : " Kosten, die von einem erfassten Verbrauch oder einer erfassten Verursachung abhängen, werden danach verteilt.";
  if (ausnahmen.length === 0) return [{ text: `Die Betriebskosten werden ${grundregel}.${verbrauch}${waerme}` }];
  return [
    {
      text: "Für die folgenden Kostenarten gilt jeweils dieser Umlageschlüssel:",
      tabelle: {
        spalten: [
          { titel: "Nr.", anteil: 0.6 },
          { titel: "Kostenart", anteil: 2.6 },
          { titel: "Umlage", anteil: 3.6 },
        ],
        zeilen: ausnahmen.map((x) => [String(x.nr), KOSTENARTEN_KURZ[x.nr - 1].kurz, UMLAGE_VERTRAGSTEXT[x.schluessel]]),
      },
    },
    { text: `Alle übrigen Betriebskosten werden ${grundregel}.${verbrauch}${waerme}` },
  ];
}

/**
 * Vorlage 1.4, wahlweise: nur Kostenarten, die der Vertrag nennt. Eine solche Klausel hat der BGH für eine im Vertrag genannte, später
 * entstandene Kostenart gebilligt (Urteil vom 27.09.2006, VIII ZR 80/06, Rn. 10–14); ob sie auch nicht genannte sonstige Betriebskosten
 * (§ 2 Nr. 17 BetrKV) tragen kann, hat er offengelassen (Urteil vom 05.10.2022, VIII ZR 117/21, Rn. 55) – die sind deshalb ausgenommen.
 */
const NEUE_KOSTEN: Absatz = {
  text:
    "Entstehen während der Mietzeit Kosten einer der oben genannten Kostenarten erstmals, trägt der Mieter auch sie im Rahmen der gesetzlichen " +
    "Vorschriften, und zwar von ihrer Entstehung an. Der Vermieter teilt ihm Grund und voraussichtliche Höhe in Textform mit und beachtet den " +
    "Grundsatz der Wirtschaftlichkeit (§ 560 Abs. 5 BGB). Sonstige Betriebskosten, die in diesem Vertrag nicht genannt sind, fallen nicht darunter.",
};

/**
 * Vorlage 1.5, wahlweise (Paket „hausstrom“): Strom der Wohnung in der Vorauszahlung enthalten. Bewusst kurz, ohne Betrag und ohne Aussage zur
 * Wirksamkeit (Entscheidung des Eigentümers); Rechtsstand und Risiko: ../strom.ts.
 */
function hausstrom(k: Kontext): Absatz {
  const anlage = k.a.strom.anlage.trim();
  return {
    text:
      `Der Strom für ${k.einheit} kommt aus einer Anlage des Hauses${anlage ? ` (${anlage})` : ""} und wird über den Zähler ${k.haus ? "des Hauses" : "der Wohnung"} erfasst. ` +
      "Der Vermieter rechnet ihn mit der jährlichen Betriebskostenabrechnung ab, nach dem gemessenen Verbrauch und zu den Kosten, die ihm dafür berechnet werden. " +
      "Die Vorauszahlung auf die Betriebskosten enthält ihn. Das Recht des Mieters, einen anderen Stromlieferanten zu wählen, bleibt unberührt.",
  };
}

export function betriebskosten(k: Kontext): Baustein {
  const b = k.a.betriebskosten;
  const direkt = b.heizung === "MIETER_DIREKT";
  const arten = KOSTENARTEN.filter((x) => !(direkt && x.waerme));
  const sonstige = b.sonstige.trim();
  const absaetze: Absatz[] = [
    {
      text:
        "Neben der Grundmiete trägt der Mieter die Betriebskosten im Sinne von § 556 BGB und der Betriebskostenverordnung " +
        "(BetrKV) für folgende Kostenarten nach § 2 BetrKV:",
      tabelle: {
        spalten: [
          { titel: "Nr.", anteil: 0.6 },
          { titel: "Kostenart", anteil: 6 },
        ],
        zeilen: [...arten.map((x) => [String(x.nr), x.text]), ...(sonstige ? [["17", `Sonstige Betriebskosten: ${sonstige}`]] : [])],
      },
    },
  ];
  if (direkt) {
    absaetze.push({
      text:
        `Heizung und Warmwasser betreibt der Mieter mit einer Anlage ${k.haus ? "im Haus" : "in der Wohnung"}; die Kosten für Energie und Brennstoff ` +
        "trägt er unmittelbar gegenüber seinem Versorger.",
    });
  }
  const heiz =
    b.heizung === "GETRENNT"
      ? `, auf die Kosten von Heizung und Warmwasser eine gesonderte monatliche Vorauszahlung von ${k.euro(k.w.heizBetrag, "Heizkosten")}`
      : "";
  if (b.art === "PAUSCHALE") {
    absaetze.push({
      text:
        `Für die Betriebskosten zahlt der Mieter eine monatliche Pauschale von ${k.euro(k.w.bkBetrag, "Betriebskosten")}; ` +
        `über sie wird nicht abgerechnet${heiz ? `. Daneben leistet er${heiz.slice(1)}, über die jährlich abgerechnet wird` : ""}. ` +
        "Ermäßigen sich die Betriebskosten, wird die Pauschale vom Zeitpunkt der Ermäßigung an entsprechend herabgesetzt (§ 560 Abs. 3 BGB).",
    });
  } else {
    absaetze.push({
      text: `Auf die Betriebskosten leistet der Mieter eine monatliche Vorauszahlung von ${k.euro(k.w.bkBetrag, "Betriebskosten")}${heiz}.`,
    });
    absaetze.push({
      text:
        "Über die Vorauszahlungen rechnet der Vermieter jährlich ab. Die Abrechnung muss dem Mieter spätestens bis zum Ablauf " +
        "des zwölften Monats nach Ende des Abrechnungszeitraums zugehen (§ 556 Abs. 3 BGB). Nach einer Abrechnung kann jede " +
        "Partei die Vorauszahlungen durch Erklärung in Textform auf eine angemessene Höhe anpassen (§ 560 Abs. 4 BGB).",
    });
  }
  if (b.art === "VORAUSZAHLUNG" || b.heizung === "GETRENNT") absaetze.push(...umlage(k));
  if (b.neueKosten && b.art === "VORAUSZAHLUNG") absaetze.push(NEUE_KOSTEN);
  if (k.a.strom.aktiv && b.art === "VORAUSZAHLUNG") absaetze.push(hausstrom(k));
  return { id: "betriebskosten", titel: "Betriebskosten", absaetze };
}

export function zahlung(k: Kontext): Baustein {
  const z = k.a.zahlung;
  const absaetze: Absatz[] = [
    {
      text:
        `Die Miete (Grundmiete und Betriebskosten nach ${verweis("miete")} und ${verweis("betriebskosten")}) ist monatlich im Voraus, ` +
        "spätestens bis zum dritten Werktag des Monats, zu zahlen (§ 556b Abs. 1 BGB). Rechtzeitig ist die Zahlung, wenn der Mieter " +
        "sie bis dahin veranlasst hat.",
    },
  ];
  const konto = {
    spalten: [{ titel: "", anteil: 1.4 }, { titel: "", anteil: 4 }],
    zeilen: [
      ["Kontoinhaber", k.t(z.inhaber, "Kontoinhaber")],
      ["IBAN", k.w.iban ? formatiereIban(k.w.iban) : k.t(null, "IBAN")],
      ...(z.bank.trim() ? [["Bank", z.bank.trim()]] : []),
    ],
  };
  if (z.lastschrift) {
    absaetze.push({
      text:
        "Die Parteien vereinbaren die Zahlung im SEPA-Lastschriftverfahren. Der Mieter erteilt dem Vermieter dazu ein gesondertes " +
        "Lastschriftmandat und sorgt zum Fälligkeitstag für Deckung. Widerruft er das Mandat, zahlt er durch Überweisung" +
        (k.w.iban ? " auf das folgende Konto:" : "."),
      ...(k.w.iban ? { tabelle: konto } : {}),
    });
  } else {
    absaetze.push({ text: "Der Mieter zahlt auf das folgende Konto des Vermieters:", tabelle: konto });
  }
  if (k.w.beginn && k.w.beginn.getUTCDate() !== 1) {
    absaetze.push({ text: "Für den ersten, angebrochenen Monat ist die Miete anteilig nach Tagen zu zahlen." });
  }
  return { id: "zahlung", titel: "Zahlung der Miete", absaetze };
}
