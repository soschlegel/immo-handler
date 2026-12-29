// Mustertexte „Mieterhöhungsverlangen“ (§ 558a BGB) und „Anpassung der Miete nach dem Verbraucherpreisindex“ (§ 557b Abs. 3
// BGB), Paket „mieterhoehung“. Eigene Texte der App, Muster ohne Rechtsberatung; reine Funktionen, Geld nur über `euroText`.
//
// Regeln des Texts:
// 1. Verlangen: bisherige und neue Miete (Betrag und je m²), Erhöhungsbetrag, Begründung nach der gewählten Art mit den
//    eingetragenen Angaben, Wartefrist, Kappungsgrenze, Bitte um Zustimmung bis zum Fristende, Beginn der neuen Miete,
//    unveränderte Vorauszahlung, neue Gesamtmiete; dahinter eine vorbereitete Zustimmungserklärung (eigene Seite).
// 2. Angaben aus einem qualifizierten Mietspiegel stehen auch dann im Verlangen, wenn anders begründet wird (§ 558a Abs. 3).
// 3. Kein Hinweis auf Klage oder Kündigung, auch nicht neutral.
// 4. Indexerklärung: beide Indexstände mit Monat und Basisjahr, Änderung, Rechenweg (auch gedämpft), bisherige und neue
//    Miete, Betrag der Änderung, ab wann zu zahlen; keine Zustimmung nötig. Bei gefallenem Index entsprechend als Senkung.
// 5. Beide nennen den angenommenen Zugang und was bei späterem Zugang gilt.
// 6. Zeichen nur aus `PDF_ZEICHEN`; „ich“/„wir“ über `formWahl`.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { mieteJeQmCent } from "@/lib/mietrecht/vergleichsmiete";
import { formatiereBp } from "@/lib/prozent";
import { adresseText, briefForm, briefRahmen, kontaktSatz, kontoText, mietsacheText, saetze, type Brief, type BriefBank, type BriefMieter, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { Anschrift } from "@/lib/schreiben/empfaenger";
import { namenListe } from "@/lib/schreiben/namen";
import type { Begruendung } from "./arten";
import { daempfungFormel, daempfungJahreText, indexwertText, monatsText, type IndexErgebnis, type IndexStand } from "./indexmiete";
import type { VergleichsmieteErgebnis } from "./regeln";

export const MIETERHOEHUNG_VORLAGE = { version: "1.0", stand: "24.12.2026" } as const;

interface Kopf {
  vermieter: BriefVermieter[];
  bank: BriefBank | null;
  mieter: BriefMieter[];
  mietsache: Mietsache;
  empfaenger?: Anschrift;
  datum: Date;
  /** angenommener Zugang */
  zugang: Date;
  zusatz: string | null;
}

export interface Vergleichswohnung {
  /** Anschrift und Lage im Haus */
  anschrift: string;
  flaecheHundertstelQm: number;
  mieteJeQmCent: number;
}

export interface VerlangenEingabe extends Kopf {
  ergebnis: VergleichsmieteErgebnis;
  neuCent: number;
  flaecheHundertstelQm: number;
  begruendung: Begruendung;
  spanne: { vonCent: number; bisCent: number; mittelCent: number | null } | null;
  quelle: string | null;
  stand: Date | null;
  /** Einordnung der Wohnung in Worten */
  einordnung: string | null;
  /** Angaben aus einem qualifizierten Mietspiegel, wenn anders begründet wird (Regel 2) */
  qualifizierteAngaben: string | null;
  vergleichswohnungen: Vergleichswohnung[];
  /** Quelle der abgesenkten Kappungsgrenze (Verordnung) */
  kappungQuelle: string | null;
}

export interface Zustimmung {
  titel: string;
  empfaenger: string[];
  absaetze: string[];
  /** Namen der Mieter, je ein Unterschriftsfeld */
  mieter: string[];
}

export interface Verlangen {
  brief: Brief;
  zustimmung: Zustimmung;
}

const qm = (cent: number) => `${euroText(cent)} je m²`;

/** „80,00“ aus Hundertstel m² */
export function flaecheText(hundertstel: number): string {
  return `${Math.floor(hundertstel / 100)},${String(hundertstel % 100).padStart(2, "0")} m²`;
}

const punkt = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** Zeile „Vorauszahlung“ und „Gesamtmiete“ der Tabelle; ohne Vorauszahlung entfallen beide. */
function gesamtZeilen(vorauszahlungCent: number | null, bisherCent: number, neuCent: number, vierSpalten: boolean): string[][] {
  if (!vorauszahlungCent) return [];
  const mehr = (cent: number) => (vierSpalten ? [cent === 0 ? "unverändert" : euroText(cent)] : []);
  return [
    ["Vorauszahlung auf die Betriebskosten", euroText(vorauszahlungCent), euroText(vorauszahlungCent), ...mehr(0)],
    ["Gesamtmiete im Monat", euroText(bisherCent + vorauszahlungCent), euroText(neuCent + vorauszahlungCent), ...mehr(neuCent - bisherCent)],
  ];
}

const BEGRUENDUNG_SATZ: Record<Exclude<Begruendung, "VERGLEICHSWOHNUNGEN">, (quelle: string) => string> = {
  MIETSPIEGEL: (q) => `Zur Begründung nehme ich Bezug auf den Mietspiegel (${q}).`,
  QUALIFIZIERTER_MIETSPIEGEL: (q) => `Zur Begründung nehme ich Bezug auf den qualifizierten Mietspiegel (${q}).`,
  MIETDATENBANK: (q) => `Zur Begründung nehme ich Bezug auf die Auskunft aus der Mietdatenbank (${q}).`,
  GUTACHTEN: (q) => `Zur Begründung nehme ich Bezug auf das Gutachten eines öffentlich bestellten und vereidigten Sachverständigen (${q}).`,
};

export function baueVerlangen(e: VerlangenEingabe): Verlangen {
  const { form, f } = briefForm(e.vermieter);
  const r = e.ergebnis;
  const mehr = e.neuCent - r.bisherCent;
  const neuQm = mieteJeQmCent(e.neuCent, e.flaecheHundertstelQm)!;
  const bisherQm = mieteJeQmCent(r.bisherCent, e.flaecheHundertstelQm)!;
  const ort = `${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)}`;
  const wirksam = formatiereDatum(r.wirksamAb);
  const frist = formatiereDatum(r.fristBis);

  const quelle = [e.quelle?.trim(), e.stand ? `Stand ${formatiereDatum(e.stand)}` : null].filter(Boolean).join(", ");
  const spanne = e.spanne
    ? e.spanne.vonCent === e.spanne.bisCent
      ? `Danach beträgt die ortsübliche Vergleichsmiete ${qm(e.spanne.bisCent)}.`
      : `Danach liegt die ortsübliche Vergleichsmiete zwischen ${qm(e.spanne.vonCent)} und ${qm(e.spanne.bisCent)}${e.spanne.mittelCent !== null ? `, im Mittel bei ${qm(e.spanne.mittelCent)}` : ""}.`
    : null;
  const einordnung = e.einordnung?.trim() ? punkt(e.einordnung.trim()) : null;
  const begruendung: string[] =
    e.begruendung === "VERGLEICHSWOHNUNGEN"
      ? [
          [
            `Zur Begründung ${f("benenne ich", "benennen wir")} drei vergleichbare Wohnungen (Miete jeweils ohne Betriebskosten):`,
            ...e.vergleichswohnungen.map((w, i) => `${i + 1}. ${w.anschrift.trim()}: ${flaecheText(w.flaecheHundertstelQm)}, ${qm(w.mieteJeQmCent)}`),
          ].join("\n"),
          ...(einordnung ? [einordnung] : []),
        ]
      : [saetze(BEGRUENDUNG_SATZ[e.begruendung](quelle).replace("nehme ich", f("nehme ich", "nehmen wir")), spanne, einordnung, `Die neue Miete von ${qm(neuQm)} geht darüber nicht hinaus.`)];
  const qualifiziert = e.begruendung !== "QUALIFIZIERTER_MIETSPIEGEL" && e.qualifizierteAngaben?.trim() ? [`Der qualifizierte Mietspiegel enthält für die Wohnung folgende Angaben: ${punkt(e.qualifizierteAngaben.trim())}`] : [];

  const letzte = formatiereDatum(r.letzteErhoehung.ab);
  const wartefrist = r.letzteErhoehung.art === "beginn" ? `Die Kaltmiete ist seit Beginn des Mietverhältnisses am ${letzte} nicht erhöht worden` : `Die Kaltmiete ist zuletzt zum ${letzte} erhöht worden`;
  const ausnahme = r.ausgenommenSeitLetzter ? "; Erhöhungen wegen Modernisierung oder Betriebskosten (§§ 559 bis 560 BGB) bleiben dabei außer Betracht" : "";
  const k = r.kappung;
  const kappung = saetze(
    k.anfangsmiete ? `Zu Beginn des Mietverhältnisses betrug die Kaltmiete ${euroText(k.ausgangCent)}.` : `Drei Jahre vor diesem Zeitpunkt, am ${formatiereDatum(k.stichtag)}, betrug die Kaltmiete ${euroText(k.ausgangCent)}.`,
    `Innerhalb von drei Jahren darf sie um höchstens ${k.grenzeBp / 100} % steigen (§ 558 Abs. 3 BGB${k.grenzeBp === 1500 && e.kappungQuelle?.trim() ? `; abgesenkte Grenze nach ${e.kappungQuelle.trim()}` : ""})${
      k.ausgenommenCent > 0 ? `; Erhöhungen wegen Modernisierung oder Betriebskosten von zusammen ${euroText(k.ausgenommenCent)} zählen dabei nicht mit` : ""
    }, hier also auf höchstens ${euroText(k.hoechstCent)}.`,
    "Diese Grenze ist eingehalten.",
  );
  const gesamt = r.vorauszahlungCent ? `Die Vorauszahlung auf die Betriebskosten bleibt bei ${euroText(r.vorauszahlungCent)}; im Monat sind dann insgesamt ${euroText(e.neuCent + r.vorauszahlungCent)} zu zahlen` : `Im Monat sind dann ${euroText(e.neuCent)} zu zahlen`;

  const brief: Brief = {
    ...briefRahmen({ ...e, titel: "Mieterhöhungsverlangen" }),
    betreff: `Mieterhöhungsverlangen – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: [
      `${f("ich bitte", "wir bitten")} Sie, einer Erhöhung der Kaltmiete für ${ort} bis zur ortsüblichen Vergleichsmiete zuzustimmen (§ 558 BGB). Die Kaltmiete soll ab dem ${wirksam} um ${euroText(mehr)} im Monat steigen, von ${euroText(r.bisherCent)} auf ${euroText(e.neuCent)}:`,
    ],
    tabelle: {
      spalten: [
        { titel: "", anteil: 2.6 },
        { titel: "bisher", anteil: 1.2, rechts: true },
        { titel: `ab ${wirksam}`, anteil: 1.2, rechts: true },
        { titel: "Erhöhung", anteil: 1.2, rechts: true },
      ],
      zeilen: [
        ["Kaltmiete im Monat", euroText(r.bisherCent), euroText(e.neuCent), euroText(mehr)],
        [`je m² (${flaecheText(e.flaecheHundertstelQm)} Wohnfläche)`, euroText(bisherQm), euroText(neuQm), euroText(neuQm - bisherQm)],
        ...gesamtZeilen(r.vorauszahlungCent, r.bisherCent, e.neuCent, true),
      ],
      summen: [],
    },
    nachTabelle: [
      ...begruendung,
      ...qualifiziert,
      `${wartefrist}${ausnahme}. Wenn die neue Miete am ${wirksam} beginnt, liegen dazwischen mindestens 15 Monate (§ 558 Abs. 1 BGB).`,
      kappung,
      `${f("Ich bitte", "Wir bitten")} Sie, bis zum ${frist} zuzustimmen. Dafür können Sie die vorbereitete Erklärung auf der letzten Seite unterschreiben und zurückschicken. ${f("Ich gehe", "Wir gehen")} davon aus, dass Sie dieses Schreiben bis zum ${formatiereDatum(e.zugang)} erhalten; geht es Ihnen erst in einem späteren Monat zu, verschieben sich Frist und Beginn der neuen Miete entsprechend.`,
      `Mit Ihrer Zustimmung gilt die neue Kaltmiete ab dem ${wirksam}. ${gesamt}, bitte ${kontoText(e.bank)}.`,
      ...(e.zusatz?.trim() ? [e.zusatz.trim()] : []),
      saetze(`Haben Sie Fragen dazu, melden Sie sich gern bei ${f("mir", "uns")}.`, kontaktSatz(e.vermieter, form)),
    ],
    anlagen: ["vorbereitete Zustimmungserklärung"],
    vorlage: `Mustertext Mieterhöhungsverlangen ${MIETERHOEHUNG_VORLAGE.version}, Stand ${MIETERHOEHUNG_VORLAGE.stand}`,
  };

  const mieter = e.mieter.map((m) => m.name.trim());
  const einer = mieter.length === 1;
  const anschrift = (e.vermieter[0]?.anschrift ?? "").split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  return {
    brief,
    zustimmung: {
      titel: "Zustimmung zur Mieterhöhung",
      empfaenger: [namenListe([...new Set(e.vermieter.map((v) => v.name))]), ...anschrift].filter(Boolean),
      absaetze: [
        `Mieterhöhungsverlangen vom ${formatiereDatum(e.datum)} für ${ort}`,
        `${einer ? "Ich stimme" : "Wir stimmen"} zu, dass die Kaltmiete ab dem ${wirksam} von ${euroText(r.bisherCent)} um ${euroText(mehr)} auf ${euroText(e.neuCent)} im Monat steigt.${r.vorauszahlungCent ? ` Die Vorauszahlung auf die Betriebskosten von ${euroText(r.vorauszahlungCent)} bleibt unverändert; die Gesamtmiete beträgt dann ${euroText(e.neuCent + r.vorauszahlungCent)} im Monat.` : ""}`,
      ],
      mieter,
    },
  };
}

export interface IndexSchreibenEingabe extends Kopf {
  ergebnis: IndexErgebnis;
  alt: IndexStand;
  neu: IndexStand;
}

export function baueIndexSchreiben(e: IndexSchreibenEingabe): Brief {
  const { form, f } = briefForm(e.vermieter);
  const r = e.ergebnis;
  const steigt = r.neuCent >= r.bisherCent;
  const betrag = euroText(Math.abs(r.neuCent - r.bisherCent));
  const wirksam = formatiereDatum(r.wirksamAb);
  const [alt, neu] = [indexwertText(e.alt.wertZehntel), indexwertText(e.neu.wertZehntel)];
  const gedaempft = r.daempfung === "angewendet";
  const rechnung = gedaempft
    ? `Nach der gesetzlichen Begrenzung für Indexmieten in Gebieten mit abgesenkter Kappungsgrenze zählt der Teil der Änderung über 3 % ${r.jahre.length > 0 ? `im Jahr nur zur Hälfte. Je Jahr einzeln gerechnet, für angefangene Jahre mit anteiliger Grenze: ${daempfungJahreText(r)}. Zusammen sind das ${formatiereBp(r.angewendetBp, "zwei")}` : `nur zur Hälfte: ${daempfungFormel(r)}`}. Die neue Kaltmiete beträgt damit ${euroText(r.bisherCent)} ${steigt ? "plus" : "minus"} ${formatiereBp(Math.abs(r.angewendetBp), "zwei")} = ${euroText(r.neuCent)} (mit ungerundeten Werten gerechnet).`
    : `Die neue Kaltmiete beträgt ${euroText(r.bisherCent)} × ${neu} / ${alt} = ${euroText(r.neuCent)}.`;
  return {
    ...briefRahmen({ ...e, titel: "Anpassung der Miete" }),
    betreff: `Anpassung der Miete nach dem Verbraucherpreisindex – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: [
      `für ${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)} ist eine Indexmiete vereinbart (§ 557b BGB): Die Kaltmiete folgt dem Verbraucherpreisindex für Deutschland, den das Statistische Bundesamt veröffentlicht. Der Index hat sich geändert, ${f("ich passe", "wir passen")} die Kaltmiete deshalb zum ${wirksam} an:`,
    ],
    tabelle: {
      spalten: [
        { titel: "", anteil: 2.6 },
        { titel: "bisher", anteil: 1.5, rechts: true },
        { titel: "neu", anteil: 1.5, rechts: true },
      ],
      zeilen: [
        ["Monat des Indexstands", monatsText(e.alt.monat), monatsText(e.neu.monat)],
        [`Verbraucherpreisindex (${e.alt.basisjahr} = 100)`, alt, neu],
        ["Kaltmiete im Monat", euroText(r.bisherCent), euroText(r.neuCent)],
        ...gesamtZeilen(r.vorauszahlungCent, r.bisherCent, r.neuCent, false),
      ],
      summen: [],
    },
    nachTabelle: [
      `Der Index ist von ${alt} auf ${neu} ${steigt ? "gestiegen" : "gefallen"}: ${neu} / ${alt} × 100 \u2212 100 = ${formatiereBp(r.aenderungBp, "zwei")} (gerundet).`,
      `${rechnung} Die Kaltmiete ${steigt ? "steigt" : "sinkt"} also um ${betrag} im Monat.`,
      `Die Kaltmiete gilt seit dem ${formatiereDatum(r.letzteAenderung.ab)}${r.ausgenommenSeitLetzter ? " (Erhöhungen nach §§ 559 bis 560 BGB bleiben dabei außer Betracht)" : ""} und war damit bei der Änderung mindestens ein Jahr unverändert (§ 557b Abs. 2 BGB).`,
      `Bitte zahlen Sie die geänderte Miete ab dem ${wirksam}${r.vorauszahlungCent ? `, zusammen mit der unveränderten Vorauszahlung also ${euroText(r.neuCent + r.vorauszahlungCent)} im Monat,` : ""} ${kontoText(e.bank)}. ${f("Ich gehe", "Wir gehen")} davon aus, dass Sie dieses Schreiben bis zum ${formatiereDatum(e.zugang)} erhalten; geht es Ihnen erst in einem späteren Monat zu, gilt die geänderte Miete ab Beginn des übernächsten Monats danach.`,
      ...(e.zusatz?.trim() ? [e.zusatz.trim()] : []),
      saetze(`Haben Sie Fragen dazu, melden Sie sich gern bei ${f("mir", "uns")}.`, kontaktSatz(e.vermieter, form)),
    ],
    vorlage: `Mustertext Indexanpassung ${MIETERHOEHUNG_VORLAGE.version}, Stand ${MIETERHOEHUNG_VORLAGE.stand}`,
  };
}
