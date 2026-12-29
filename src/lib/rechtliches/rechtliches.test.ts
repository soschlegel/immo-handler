import { describe, expect, it } from "vitest";
import { datenschutzAbschnitte } from "./datenschutz";
import { impressum, IMPRESSUM_EMAIL_FEHLT, IMPRESSUM_FEHLT } from "./impressum";
import { istEigenesNetz, kiArtVon } from "./ki-art";
import { MIETER_ANLASS } from "@/lib/erinnerungen/mieter-anlaesse";
import { alsText, RECHTLICHES_FASSUNG, type Betreiber, type RechtlicherKontext } from "./kontext";
import { nutzungsAbschnitte } from "./nutzungsbedingungen";

const ohne: RechtlicherKontext = { betreiber: null, anmeldewege: ["GitHub", "Google"], gmail: null, versand: null, ki: null };
const betreiber: Betreiber = {
  name: "Beispiel Vermietung GmbH",
  anschrift: "Testweg 1\n12345 Teststadt",
  vertretenDurch: "Erika Test",
  email: "kontakt@example.org",
  telefon: "0123 456789",
};
const ds = (k: Partial<RechtlicherKontext>) => alsText(datenschutzAbschnitte({ ...ohne, ...k }));
const empfaenger = (k: Partial<RechtlicherKontext>) => alsText(datenschutzAbschnitte({ ...ohne, ...k }).filter((a) => a.titel === "Empfänger"));

describe("Datenschutzerklärung", () => {
  it("ohne Betreiber neutral, nie Platzhalter", () => {
    const t = ds({});
    expect(t).toContain("der Betreiber dieser Installation");
    expect(t).toContain("über die Person, die Sie eingeladen hat");
    expect(t).not.toMatch(/Mustermann|Musterstraße|undefined|null/);
  });

  it("mit Betreiber: Name, vertreten durch, Anschrift einzeilig, Kontakt per E-Mail – Telefon nicht nötig", () => {
    const t = ds({ betreiber });
    expect(t).toContain("Verantwortlich ist Beispiel Vermietung GmbH.");
    expect(t).toContain("Vertreten durch: Erika Test.");
    expect(t).toContain("Testweg 1, 12345 Teststadt");
    expect(t).toContain("per E-Mail an kontakt@example.org");
    expect(t).not.toContain("über die Person, die Sie eingeladen hat");
  });

  it("Betreiber ohne E-Mail: Kontakt über die einladende Person", () => {
    expect(ds({ betreiber: { ...betreiber, email: null } })).toContain("über die Person, die Sie eingeladen hat");
  });

  it("Anmeldewege: genannt, wie eingerichtet; ohne Anbieter kein Punkt und keine leeren Klammern", () => {
    expect(empfaenger({})).toContain("Anmeldedienste (GitHub, Google)");
    expect(empfaenger({ anmeldewege: ["Google"] })).toContain("Anmeldedienste (Google)");
    expect(empfaenger({ anmeldewege: [] })).not.toContain("Anmeldedienste");
    expect(ds({ anmeldewege: [] })).not.toContain("()");
    // Passwort-Anmeldung und zweiter Faktor für Mieter stehen immer da.
    expect(ds({})).toContain("mit E-Mail-Adresse und Passwort");
    expect(ds({})).toContain("zweiter Faktor");
  });

  it("Gmail: Abschnitt mit Limited Use nur verbunden bzw. mit gespeicherten E-Mails", () => {
    expect(ds({})).not.toContain("E-Mails aus Gmail");
    expect(ds({})).not.toContain("Limited Use");
    const an = ds({ gmail: "verbunden" });
    expect(an).toContain("gmail.readonly");
    expect(an).toContain("Limited Use");
    expect(an).toContain("nicht zum Trainieren von KI-Modellen");
    expect(an).toContain("Über das Postfach sendet die App keine E-Mails");
    expect(empfaenger({ gmail: "verbunden" })).toContain("Google (Gmail)");
    const getrennt = ds({ gmail: "getrennt" });
    expect(getrennt).toContain("kein Gmail-Postfach verbunden");
    expect(getrennt).toContain("Limited Use");
    expect(empfaenger({ gmail: "getrennt" })).not.toContain("Google (Gmail)");
  });

  it("Mailversand: nur mit eingestelltem Weg, je Weg der passende Empfänger; Gmail widerspricht sich nicht", () => {
    expect(ds({})).not.toContain("Gesendete E-Mails");
    expect(ds({ gmail: "verbunden" })).not.toContain("gmail.send");
    const SMTP = { gmail: false, smtp: true };
    const GMAIL = { gmail: true, smtp: false };
    const smtp = ds({ versand: SMTP, gmail: "verbunden" });
    expect(smtp).toContain("sieht sich eine Person vorher an und sendet sie selbst");
    expect(smtp).toContain("Mietangebot und Vertragsentwurf an Mietinteressenten");
    expect(smtp).toContain("abgelegte Dokumente an Empfänger, die die Person selbst einträgt");
    expect(smtp).toContain("Über das Postfach sendet die App keine E-Mails");
    expect(empfaenger({ versand: SMTP })).toContain("eingetragenen Mailserver (SMTP)");
    expect(empfaenger({ versand: SMTP })).not.toContain("Google (Gmail) beim Senden");
    const gmail = ds({ versand: GMAIL, gmail: "verbunden" });
    expect(gmail).toContain("gmail.send");
    expect(gmail).not.toContain("sendet die App keine E-Mails");
    expect(gmail).toContain("Limited Use");
    expect(empfaenger({ versand: GMAIL })).toContain("Google (Gmail) beim Senden");
    // je Eigentümer ein anderer Weg: beide Empfänger
    expect(empfaenger({ versand: { gmail: true, smtp: true } })).toMatch(/Google \(Gmail\) beim Senden[\s\S]*eingetragenen Mailserver/);
    expect(ds({ versand: "frueher" })).toContain("Derzeit sendet die App keine E-Mails.");
    expect(empfaenger({ versand: "frueher" })).not.toContain("beim Senden");
  });

  it("KI: fremd und lokal unterschieden, ohne Endpunkt kein Punkt", () => {
    expect(empfaenger({})).not.toContain("KI-Auswertung");
    const fremd = empfaenger({ ki: "fremd" });
    expect(fremd).toContain("KI-Auswertung durch einen fremden Dienst");
    expect(fremd).toContain("Bedingungen und Datenschutzbestimmungen des Anbieters");
    expect(fremd).not.toContain("im eigenen Netz");
    const lokal = empfaenger({ ki: "lokal" });
    expect(lokal).toContain("KI-Auswertung im eigenen Netz");
    expect(lokal).toContain("verlässt dabei das Netz des Betreibers nicht");
    expect(lokal).not.toContain("fremden Dienst");
  });

  it("nennt immer Mieter, API-Keys/MCP, Cookies, localStorage, Service Worker, Eingang 30 Tage und Sicherungen", () => {
    const t = ds({});
    for (const teil of [
      "Für Mieterinnen und Mieter",
      "Art. 6 Abs. 1 lit. b DSGVO",
      "Aufbewahrungspflichten",
      "REST bzw. MCP",
      "nur technisch notwendige Cookies",
      "localStorage",
      "Service Worker",
      "höchstens 30 Tage",
      "Übergabeprotokolle",
      "Unterschriften",
      "AuditLog",
      "Sicherungen",
      "Aufsichtsbehörde",
      "kein Tracking",
    ]) {
      expect(t, teil).toContain(teil);
    }
  });

  it("Mitteilungen am Gerät (Paket „erinnerungen“): Push-Dienste als Empfänger, was hinausgeht, Speicherung, Abschalten", () => {
    const t = ds({});
    for (const teil of ["Push-Dienste der Browser-Hersteller", "Ende-zu-Ende verschlüsselt", "weder Mieter noch Beträge", "mit Einzelheiten", "Einstellungen › Erinnerungen", "nach 90 Tagen", "Mieter bekommen keine Erinnerungen"]) {
      expect(t, teil).toContain(teil);
    }
  });
});

describe("Nutzungsbedingungen", () => {
  it("Einladung, Pflichten, KI-Vorschläge, Mustertext ohne Rechtsberatung, ohne Gewähr, /mein", () => {
    const t = alsText(nutzungsAbschnitte(ohne));
    for (const teil of ["eingeladen", "API-Keys", "Vorschläge", "keine Rechtsberatung", "ohne Gewähr", "(/mein)", "angepasst"]) {
      expect(t, teil).toContain(teil);
    }
    expect(t).toContain("der Betreiber dieser Installation");
    expect(alsText(nutzungsAbschnitte({ ...ohne, betreiber }))).toContain("von Beispiel Vermietung GmbH privat betrieben");
  });
});

describe("Impressum", () => {
  it("ohne Angaben ein deutlicher Hinweis statt Platzhaltern", () => {
    const i = impressum(ohne);
    expect(i.betreiber).toBeNull();
    expect(i.hinweis).toBe(IMPRESSUM_FEHLT);
    expect(i.vollstaendig).toBe(false);
  });

  it("mit Angaben: Anschrift in Zeilen, vollständig mit E-Mail, sonst Hinweis", () => {
    const i = impressum({ ...ohne, betreiber });
    expect(i.vollstaendig).toBe(true);
    expect(i.hinweis).toBeNull();
    expect(i.betreiber === null ? [] : i.anschrift).toEqual(["Testweg 1", "12345 Teststadt"]);
    const ohneMail = impressum({ ...ohne, betreiber: { ...betreiber, email: null } });
    expect(ohneMail.vollstaendig).toBe(false);
    expect(ohneMail.hinweis).toBe(IMPRESSUM_EMAIL_FEHLT);
  });
});

describe("Art des KI-Endpunkts", () => {
  it("eigenes Netz: localhost, private Bereiche, link-lokal, Namen ohne Punkt, .local/.lan", () => {
    for (const h of ["localhost", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.178.20", "169.254.1.1", "[::1]", "fd12:3456::1", "fe80::1", "ollama", "nas.local", "pc.lan", "x.home.arpa"]) {
      expect(istEigenesNetz(h), h).toBe(true);
    }
    for (const h of ["api.anthropic.com", "8.8.8.8", "172.32.0.1", "192.169.0.1", "ki.example.com", "2001:db8::1", ""]) {
      expect(istEigenesNetz(h), h).toBe(false);
    }
  });

  it("Anthropic immer fremd, OpenAI-kompatibel nach Adresse, Unlesbares fremd", () => {
    expect(kiArtVon({ art: "ANTHROPIC", basisUrl: null })).toBe("fremd");
    expect(kiArtVon({ art: "OPENAI_KOMPATIBEL", basisUrl: "http://localhost:11434/v1" })).toBe("lokal");
    expect(kiArtVon({ art: "OPENAI_KOMPATIBEL", basisUrl: "https://api.openai.com/v1" })).toBe("fremd");
    expect(kiArtVon({ art: "OPENAI_KOMPATIBEL", basisUrl: "kaputt" })).toBe("fremd");
  });

  it("Paket „mieterhoehung“: Mietanpassung, Verlangen und Zustimmung stehen in beiden Teilen", () => {
    const t = ds({ betreiber });
    expect(t).toContain("vereinbarte Art der Mietanpassung");
    expect(t).toContain("ob und wann Sie zugestimmt haben");
  });

  it("Paket „kuendigung“: Kündigung und Aufhebungsvertrag stehen in beiden Teilen", () => {
    const t = ds({ betreiber });
    expect(t).toContain("Kündigungen mit Zugang, Form, angegebenem Grund und Mietende");
    expect(t).toContain("Endet Ihr Mietverhältnis durch Kündigung oder Aufhebungsvertrag");
  });

  it("Paket „schaeden“: Schadensmeldungen mit Fotos stehen in beiden Teilen, Weitergabe der Mieterdaten nur auf Auswahl", () => {
    const t = ds({ betreiber });
    expect(t).toContain("Schäden an Objekten und Einheiten");
    expect(t).toContain("Angaben zu Aufnahmeort und Gerät gehen dabei verloren");
    expect(t).toContain("nur, wenn er das im Einzelfall ausdrücklich auswählt");
  });

  it("Paket „nacharbeit6“: Termin, Lesestand und sofortige Mitteilung bei Notfall stehen im Teil für Mieter, ohne E-Mail", () => {
    const t = ds({ betreiber });
    expect(t).toContain("bis Sie die Meldung geöffnet haben");
    expect(t).toContain("Tag und Zeitfenster eines Handwerkertermins sehen Sie");
    expect(t).toContain("auch in ihrer Ruhezeit");
    expect(t).toContain("E-Mails schickt die App Ihnen nicht");
  });

  it("Paket „nacharbeit7“: Push für Mieter – was gespeichert und übermittelt wird, Einwilligung und Widerruf", () => {
    const t = ds({ betreiber });
    for (const teil of ["Mitteilungen auf Ihr Gerät (freiwillig)", MIETER_ANLASS["schaden-neues"].text, "weder Titel noch Inhalt, Termin, Namen oder Anschrift", "Ihre Einwilligung", "Sie widerrufen sie jederzeit", "wenn Ihr Zugang gesperrt wird", "oder ein Mieter Mitteilungen auf einem Gerät ein"]) {
      expect(t, teil).toContain(teil);
    }
    expect(t).not.toContain("Mitteilung auf Ihr Gerät schickt die App Ihnen dazu nicht");
    expect(alsText(nutzungsAbschnitte(ohne))).toContain("ohne Gewähr, dass sie ankommen");
  });

  it("Paket „interessenten“: Zeitpunkte, Rechtsgrundlagen, Fristen, Nachweise ohne KI; keine Einwilligung; Bankverbindung des Mieters", () => {
    const t = ds({ betreiber });
    expect(t).toContain("Für Mietinteressenten");
    expect(t).toContain("spätestens sechs Monate nach der Absage");
    expect(t).toContain("gehen nicht an eine KI und sind über Schnittstellen nicht abrufbar");
    expect(t).toContain("Eine Einwilligung wird nicht verlangt");
    expect(t).toContain("§ 19 Bundesmeldegesetz");
    expect(t).not.toContain("wird nicht gesondert gespeichert");
    // PIN und Übernahme ins Mietverhältnis; keine Zusage, die die App nicht hält
    expect(t).toContain("nach fünf falschen Eingaben ist der Link gesperrt");
    expect(t).toContain("bis 30 Minuten nach der letzten Eingabe");
    expect(t).toContain("in der Regel ein Jahr nach Mietbeginn");
    expect(t).toContain("gelöscht wird nach Bestätigung durch eine Person, nie von selbst");
    expect(t).not.toContain("ohne Konto und ohne Cookies");
  });

  it("Fassung mit Datum", () => {
    expect(RECHTLICHES_FASSUNG).toMatch(/^\d{2}\.\d{2}\.\d{4}, Fassung \d+$/);
  });
});

describe("Paket „nachzug2“: Oberbegriff „Einheit“ statt „Wohnung“", () => {
  it("Datenschutz nennt Einheiten bzw. die Mietsache, „Wohnung“ nur als Beispiel einer Art", () => {
    const t = ds({ betreiber });
    expect(t).toContain("seine Einheiten (Wohnungen, Häuser, Stellplätze), Mietverhältnisse");
    expect(t).toContain("Wohnobjekte und Einheiten (Lage,");
    expect(t).toContain("zum Zustand der gemieteten Einheit bei Übergabe");
    expect(t).toContain("wenn Ihre Mietsache zu ihren Objekten gehört");
    expect(t.replace("(Wohnungen, Häuser, Stellplätze)", "")).not.toMatch(/Wohnung(en)?\b/);
    expect(RECHTLICHES_FASSUNG).toBe("29.12.2026, Fassung 32");
  });
});
