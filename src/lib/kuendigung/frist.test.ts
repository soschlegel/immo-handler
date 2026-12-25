import { describe, expect, it } from "vitest";
import { dritterWerktag } from "@/lib/mietkonto/werktage";
import { berechneKuendigung, HINWEIS_SAMSTAG, dritterWerktagKuendigung, werktagNummer, type FristEingabe } from "./frist";
import { begruendungFehlt, bestaetigungHinweis, endeBeimBestaetigen, endeNachRuecknahme, geltendesEnde, kuendigungHinweise, vermieterEndeGilt, type AndereKuendigung } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const mieter = (zugang: string, p: Partial<FristEingabe> = {}) => berechneKuendigung({ von: "MIETER", art: "ORDENTLICH", beginn: tag("2020-01-01"), zugangAm: tag(zugang), ...p });
const vermieter = (zugang: string, beginn: string, p: Partial<FristEingabe> = {}) => mieter(zugang, { von: "VERMIETER", beginn: tag(beginn), ...p });

describe("dritter Werktag der Kündigungsfrist", () => {
  it.each([
    // [Monat, gezählter dritter Werktag, Ablauf der Frist]
    ["2027-03-10", "2027-03-03", "2027-03-03"], // Mo, Di, Mi
    ["2027-07-10", "2027-07-03", "2027-07-05"], // Do, Fr, Sa → Mo (§ 193 BGB)
    ["2027-01-10", "2027-01-05", "2027-01-05"], // Fr 1. Neujahr, Sa 2. zählt, So, Mo 4., Di 5.
    ["2027-10-10", "2027-10-04", "2027-10-04"], // Fr, Sa, (So = Feiertag), Mo
    ["2027-05-10", "2027-05-05", "2027-05-05"], // Sa 1. Mai Feiertag, So, Mo, Di, Mi
    ["2026-04-10", "2026-04-04", "2026-04-07"], // Mi, Do, Karfreitag, Sa → Ostersonntag, Ostermontag → Di
  ])("%s: gezählt %s, Ablauf %s", (monat, gezaehlt, ablauf) => {
    const r = dritterWerktagKuendigung(tag(monat));
    expect([iso(r.gezaehlt), iso(r.ablauf)]).toEqual([gezaehlt, ablauf]);
  });

  it("unterscheidet sich von der Fälligkeit der Miete, wo der Samstag nie zählt", () => {
    expect(iso(dritterWerktagKuendigung(tag("2027-10-01")).ablauf)).toBe("2027-10-04");
    expect(iso(dritterWerktag(2027, 9))).toBe("2027-10-05");
  });

  it("zählt die Werktage eines Tages; Sonn- und Feiertage sind keine", () => {
    expect(werktagNummer(tag("2027-03-03"))).toBe(3);
    expect(werktagNummer(tag("2027-03-07"))).toBeNull();
    expect(werktagNummer(tag("2027-05-01"))).toBeNull();
  });
});

describe("Kündigung durch den Mieter", () => {
  it.each([
    ["2027-03-03", "2027-05-31"], // am dritten Werktag
    ["2027-03-04", "2027-06-30"], // einen Tag später
    ["2027-07-05", "2027-09-30"], // dritter Werktag Samstag, Montag noch rechtzeitig
    ["2027-07-06", "2027-10-31"],
    ["2027-11-30", "2028-02-29"], // Jahreswechsel, Schaltjahr
    ["2027-02-28", "2027-05-31"], // Sonntag, zählt der Folgemonat
  ])("Zugang %s → Ende %s", (zugang, ende) => {
    expect(iso(mieter(zugang).berechnetesEnde)).toBe(ende);
  });

  it("nennt Rechenweg, Vorschrift und den Hinweis auf Landesfeiertage, nie ein Urteil zur Wirksamkeit", () => {
    const r = mieter("2027-07-05");
    expect(r.rechenweg).toEqual([
      "Zugang am Montag, 05.07.2027, das ist der 4. Werktag im Juli 2027.",
      "Der dritte Werktag im Juli 2027 ist ein Samstag (03.07.2027); die Frist läuft deshalb erst am nächsten Werktag ab, Montag, 05.07.2027 (§ 193 BGB).",
      "Der Zugang ist rechtzeitig; es zählt der Juli 2027.",
      "Frist drei Monate; Mietende 30.09.2027.",
    ]);
    expect(r.vorschrift).toBe("§ 573c Abs. 1 BGB");
    expect(r.hinweise.join(" ")).toContain("einzelnen Bundesländern");
    // der Hinweis zum Samstag nur, wenn der dritte Werktag ein Samstag ist
    expect(r.hinweise).toContain(HINWEIS_SAMSTAG);
    expect(mieter("2027-03-03").hinweise).not.toContain(HINWEIS_SAMSTAG);
    expect([...r.rechenweg, ...r.hinweise].join(" ")).not.toMatch(/wirksam/);
  });

  it("die lange Mietdauer ändert die Frist des Mieters nicht", () => {
    expect(iso(mieter("2027-03-03", { beginn: tag("1999-01-01") }).berechnetesEnde)).toBe("2027-05-31");
  });

  it("kürzere vereinbarte Frist gilt, eine längere nicht – beides mit Hinweis", () => {
    const kurz = mieter("2027-03-03", { vertragsfristMonate: 1 });
    expect([iso(kurz.berechnetesEnde), kurz.fristMonate]).toEqual(["2027-03-31", 1]);
    expect(kurz.hinweise[0]).toContain("kürzere Frist");
    const lang = mieter("2027-03-03", { vertragsfristMonate: 6 });
    expect([iso(lang.berechnetesEnde), lang.fristMonate]).toEqual(["2027-05-31", 3]);
    expect(lang.hinweise[0]).toContain("§ 573c Abs. 4 BGB");
  });

  it("Kündigungsausschluss: frühestes Ende ist das Monatsende, nur wenn es später liegt", () => {
    expect(iso(mieter("2027-03-03", { ausschlussBis: tag("2027-12-31") }).berechnetesEnde)).toBe("2027-12-31");
    expect(iso(mieter("2027-03-03", { ausschlussBis: tag("2027-08-15") }).berechnetesEnde)).toBe("2027-08-31");
    const vorbei = mieter("2027-03-03", { ausschlussBis: tag("2027-04-30") });
    expect(iso(vorbei.berechnetesEnde)).toBe("2027-05-31");
    expect(vorbei.hinweise.join(" ")).not.toContain("Mindestmietzeit");
  });

  it("genannter Tag: später gilt (Monatsende), früher bleibt beim frühesten Ende mit Hinweis", () => {
    expect(iso(mieter("2027-03-03", { gekuendigtZum: tag("2027-07-31") }).berechnetesEnde)).toBe("2027-07-31");
    const mitte = mieter("2027-03-03", { gekuendigtZum: tag("2027-07-15") });
    expect(iso(mitte.berechnetesEnde)).toBe("2027-07-31");
    expect(mitte.hinweise.join(" ")).toContain("kein Monatsende");
    const frueh = mieter("2027-03-03", { gekuendigtZum: tag("2027-04-30") });
    expect(iso(frueh.berechnetesEnde)).toBe("2027-05-31");
    expect(frueh.hinweise.join(" ")).toContain("frühestens am 31.05.2027");
  });
});

describe("Kündigung durch den Vermieter", () => {
  it.each([
    ["2027-02-02", "2023-01-01", "2027-04-30", 3],
    ["2027-02-02", "2022-02-03", "2027-04-30", 3], // fünf Jahre erst morgen voll
    ["2027-02-02", "2022-02-02", "2027-07-31", 6],
    ["2027-02-02", "2018-04-01", "2027-10-31", 9],
    ["2027-02-02", "2019-02-03", "2027-07-31", 6], // acht Jahre erst morgen voll
  ])("Zugang %s, Überlassung %s → Ende %s (%i Monate)", (zugang, beginn, ende, monate) => {
    const r = vermieter(zugang, beginn);
    expect([iso(r.berechnetesEnde), r.fristMonate]).toEqual([ende, monate]);
  });

  it("die Überlassung geht dem Mietbeginn vor; die vereinbarte Frist des Mieters gilt nicht", () => {
    const r = vermieter("2027-02-02", "2023-01-01", { ueberlassenAm: tag("2018-04-01"), vertragsfristMonate: 1 });
    expect(r.fristMonate).toBe(9);
    expect(r.rechenweg.at(-1)).toBe("Überlassung am 01.04.2018, seitdem sind acht Jahre vergangen: Frist neun Monate; Mietende 31.10.2027.");
  });

  it("Stellplatz: ohne Verlängerung, eigene Vorschrift", () => {
    const r = vermieter("2027-02-02", "2010-01-01", { einheitArt: "STELLPLATZ" });
    expect([iso(r.berechnetesEnde), r.vorschrift]).toEqual(["2027-04-30", "§ 580a Abs. 1 Nr. 3 BGB"]);
  });
});

describe("ohne berechnetes Ende und Regeln zum Mietende", () => {
  it.each(["AUSSERORDENTLICH", "SONDERKUENDIGUNG"] as const)("%s: kein berechnetes Ende", (art) => {
    expect(mieter("2027-03-03", { art }).berechnetesEnde).toBeNull();
  });

  it("Begründung nur bei Abweichung vom berechneten Ende", () => {
    const b = tag("2027-05-31");
    expect(begruendungFehlt(null, b, null)).toBeNull();
    expect(begruendungFehlt(b, b, null)).toBeNull();
    expect(begruendungFehlt(tag("2027-04-30"), null, null)).toBeNull();
    expect(begruendungFehlt(tag("2027-04-30"), b, " ab ")).toContain("begründen");
    expect(begruendungFehlt(tag("2027-04-30"), b, "Einigung")).toBeNull();
    expect(iso(geltendesEnde({ festgelegtesEnde: null }, b))).toBe("2027-05-31");
  });

  it("Zurücknehmen stellt das vorige Ende her, außer es wurde inzwischen geändert", () => {
    const k = { status: "BESTAETIGT" as const, gesetztesEnde: tag("2027-05-31"), vorigesEnde: null };
    expect(endeNachRuecknahme(k, tag("2027-05-31"))).toEqual({ aendern: true, ende: null, hinweis: null });
    const anders = endeNachRuecknahme(k, tag("2027-06-30"));
    expect(anders.aendern).toBe(false);
    expect(anders.hinweis).toContain("30.06.2027 statt 31.05.2027");
    expect(endeNachRuecknahme({ ...k, status: "ERFASST" }, null).aendern).toBe(false);
  });

  it("Kündigungen beider Seiten: das frühere Ende gilt, beim Zurücknehmen das der verbleibenden (Beispiele A und B)", () => {
    const okt = tag("2026-10-31");
    const vermieterK: AndereKuendigung = { von: "VERMIETER", status: "BESTAETIGT", gesetztesEnde: okt, vorigesEnde: null };
    const mieterK = (ende: string) => ({ von: "MIETER" as const, status: "BESTAETIGT" as const, gesetztesEnde: tag(ende), vorigesEnde: null });
    // A: die zweite endet früher
    expect(endeBeimBestaetigen(tag("2026-09-30"), okt, vermieterK)).toEqual({ aendern: true, ende: tag("2026-09-30") });
    expect(endeNachRuecknahme(mieterK("2026-09-30"), tag("2026-09-30"), vermieterK)).toEqual({ aendern: true, ende: okt, hinweis: null });
    // B: die zweite endet später oder am selben Tag
    expect(endeBeimBestaetigen(tag("2026-12-31"), okt, vermieterK)).toEqual({ aendern: false, ende: okt });
    expect(endeBeimBestaetigen(okt, okt, vermieterK).aendern).toBe(false);
    expect(endeNachRuecknahme(vermieterK, okt, mieterK("2026-12-31")).ende).toEqual(tag("2026-12-31"));
    const bleibt = endeNachRuecknahme(mieterK("2026-12-31"), okt, vermieterK);
    expect([bleibt.aendern, bleibt.hinweis]).toEqual([false, expect.stringContaining("Kündigung des Vermieters")]);
    expect(vermieterEndeGilt(mieterK("2026-12-31"), okt, vermieterK)).toBe(true);
    expect(vermieterEndeGilt(mieterK("2026-10-31"), okt, vermieterK)).toBe(false);
    // nur erfasst zählt nicht: das bisherige Verhalten
    const erfasst: AndereKuendigung = { ...vermieterK, status: "ERFASST", gesetztesEnde: null };
    expect(endeBeimBestaetigen(tag("2026-12-31"), okt, erfasst).aendern).toBe(true);
    expect(endeNachRuecknahme(mieterK("2026-09-30"), tag("2026-09-30"), erfasst)).toEqual({ aendern: true, ende: null, hinweis: null });
  });

  it("Regel 7: Reihenfolge und Herkunft entscheiden, ob das von Hand gesetzte Ende oder das der anderen Kündigung gilt", () => {
    const um = (n: number) => new Date(Date.UTC(2026, 7, 1, 10, n));
    const v: AndereKuendigung = { von: "VERMIETER", status: "BESTAETIGT", gesetztesEnde: tag("2026-10-31"), vorigesEnde: tag("2026-12-31"), bestaetigtUm: um(1), vorigesAusAnderer: false };
    const m: AndereKuendigung = { von: "MIETER", status: "BESTAETIGT", gesetztesEnde: tag("2026-09-30"), vorigesEnde: tag("2026-12-31"), bestaetigtUm: um(2), vorigesAusAnderer: false };
    const danach = (k: AndereKuendigung, andere: AndereKuendigung) => iso(endeNachRuecknahme(k, tag("2026-09-30"), andere).ende);
    // Hand 31.12. vor V und noch einmal nach V: gleiches voriges Ende, trotzdem gilt das von Hand gesetzte
    expect(danach(m, v)).toBe("2026-12-31");
    expect(danach({ ...m, vorigesAusAnderer: true }, v)).toBe("2026-10-31");
    expect(danach({ ...m, bestaetigtUm: um(0) }, v)).toBe("2026-10-31");
    // beide zum selben Tag, dazwischen von Hand später gesetzt
    expect(iso(endeNachRuecknahme({ ...m, gesetztesEnde: v.gesetztesEnde }, tag("2026-10-31"), v).ende)).toBe("2026-12-31");
    // vor dem Paket bestätigt: gemischt gilt die mit Zeitpunkt als spätere, ohne beide zählt nur ein abweichendes voriges Ende
    const alt = { bestaetigtUm: null, vorigesAusAnderer: null };
    expect(danach(m, { ...v, ...alt })).toBe("2026-12-31");
    expect(danach({ ...m, ...alt }, v)).toBe("2026-10-31");
    expect(danach({ ...m, ...alt }, { ...v, ...alt })).toBe("2026-10-31");
    expect(danach({ ...m, ...alt }, { ...v, ...alt, vorigesEnde: null })).toBe("2026-12-31");
  });

  it("Schreiben an die Mieter: überholt nur bei anderem Ende, ohne festgehaltenes Ende ein Hinweis zum Nachsehen", () => {
    expect(bestaetigungHinweis(tag("2026-10-31"), tag("2026-10-31"))).toBeNull();
    expect(bestaetigungHinweis(tag("2026-10-31"), tag("2026-09-30"))).toEqual({ ueberholt: true, text: expect.stringMatching(/nennt den 31\.10\.2026.*gilt der 30\.09\.2026/) });
    expect(bestaetigungHinweis(tag("2026-10-31"), null)).toMatchObject({ ueberholt: true, text: expect.stringContaining("kein Ende mehr") });
    expect(bestaetigungHinweis(null, tag("2026-10-31"))).toMatchObject({ ueberholt: false, text: expect.stringContaining("nicht festgehalten") });
  });

  it("Zurücknehmen bei beiden Kündigungen: ein früheres Ende dazwischen lebt wieder auf, ein von Hand geändertes bleibt", () => {
    const andere: AndereKuendigung = { von: "VERMIETER", status: "BESTAETIGT", gesetztesEnde: tag("2026-10-31"), vorigesEnde: null };
    const k = { status: "BESTAETIGT" as const, gesetztesEnde: tag("2026-09-15"), vorigesEnde: tag("2026-09-30") };
    expect(iso(endeNachRuecknahme(k, tag("2026-09-15"), andere).ende)).toBe("2026-09-30");
    const anders = endeNachRuecknahme(k, tag("2026-08-31"), andere);
    expect([anders.aendern, anders.hinweis]).toEqual([false, expect.stringContaining("31.08.2026 statt 15.09.2026")]);
  });

  it("Hinweis zur Kündigung der anderen Seite", () => {
    const e = { von: "MIETER" as const, form: "SCHRIFT" as const, anzahlMieter: 1, mietende: tag("2026-10-31"), andere: { von: "VERMIETER", status: "BESTAETIGT" } as const };
    expect(kuendigungHinweise({ ...e, eigenesEnde: tag("2026-09-30") })).toEqual([expect.stringContaining("Bestätigen setzt es auf den 30.09.2026")]);
    expect(kuendigungHinweise({ ...e, eigenesEnde: tag("2026-12-31") })).toEqual([expect.stringContaining("Bestätigen ändert es nicht")]);
    expect(kuendigungHinweise({ ...e, mietende: null, andere: { von: "VERMIETER", status: "ERFASST" } })).toEqual(["Auch eine Kündigung des Vermieters ist erfasst. Sind beide bestätigt, gilt das frühere Ende."]);
  });

  it("Hinweis zur Schriftform nur ohne Schriftform und nur bei Wohnraum", () => {
    const e = { von: "MIETER" as const, anzahlMieter: 1, mietende: null };
    expect(kuendigungHinweise({ ...e, form: "SCHRIFT" })).toEqual([]);
    expect(kuendigungHinweise({ ...e, form: "E_MAIL" })[0]).toContain("§ 568 Abs. 1 BGB");
    expect(kuendigungHinweise({ ...e, form: "E_MAIL", einheitArt: "STELLPLATZ" })).toEqual([]);
  });
});
