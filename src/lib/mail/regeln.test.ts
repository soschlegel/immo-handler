import { describe, expect, it } from "vitest";
import { antwortBetreff, antwortKopf, gleicherFaden, HAENGT_NACH_MS, istMailAdresse, leseEmpfaenger, mailZustand, MAX_EMPFAENGER, pruefeEmpfaenger, zitat } from "./regeln";
import { antwortText, auftragMail, schreibenMail, schreibenName } from "./texte";

describe("Empfänger", () => {
  it("nimmt gewöhnliche Adressen, mehrere mit Komma, Semikolon oder Zeile, ohne Doppelte", () => {
    expect(leseEmpfaenger(" erika@example.com, Max.Muster+haus@mail.example.com;\nERIKA@example.com ")).toEqual({ ok: true, adressen: ["erika@example.com", "Max.Muster+haus@mail.example.com"] });
    expect(leseEmpfaenger("")).toEqual({ ok: true, adressen: [] });
  });
  it.each([
    "a@b", "a@@example.com", "a b@example.com", "Erika <erika@example.com>", '"a@fremd.example"@example.com', "a@example.com(b@fremd.example)", "<a@example.com>",
    "a@example.com\rBcc: b@example.com", "a@example.com\u0000", ".a@example.com", "a.@example.com", "a@-x.example", "a@ex_ample.com", "müller@example.com", "a@müller.example", `${"a".repeat(65)}@example.com`,
  ])("lehnt %j ab", (t) => {
    expect(istMailAdresse(t)).toBe(false);
    expect(leseEmpfaenger(t).ok).toBe(false);
  });
  it("höchstens fünf, kein Massenversand", () => {
    const liste = Array.from({ length: MAX_EMPFAENGER + 1 }, (_, i) => `a${i}@example.com`);
    expect(leseEmpfaenger(liste.slice(1).join(",")).ok).toBe(true);
    expect(leseEmpfaenger(liste.join(","))).toEqual({ ok: false, meldung: "Höchstens 5 Empfänger." });
  });
  it("hebt fremde Adressen hervor", () => {
    expect(pruefeEmpfaenger(["Erika@example.com", "x@fremd.example"], [{ adresse: "erika@example.com", name: "Erika Muster" }])).toEqual([
      { adresse: "Erika@example.com", name: "Erika Muster" },
      { adresse: "x@fremd.example", name: null },
    ]);
  });
});

describe("Antwort", () => {
  it("setzt „Re:“ einmal und lässt Vorhandenes stehen", () => {
    expect(["Heizung", "Re: Heizung", "AW: Heizung", "", "a\r\nBcc: x"].map(antwortBetreff)).toEqual(["Re: Heizung", "Re: Heizung", "AW: Heizung", "Re: Ihre Nachricht", "Re: a Bcc: x"]);
  });
  it("In-Reply-To und References nach RFC 5322; Fremdes in den Kopfzeilen fällt weg", () => {
    expect(antwortKopf({ messageId: "<c@x>", referenzen: "<a@x> <b@x>" })).toEqual({ inReplyTo: "<c@x>", referenzen: "<a@x> <b@x> <c@x>" });
    expect(antwortKopf({ messageId: "<c@x>", referenzen: null })).toEqual({ inReplyTo: "<c@x>", referenzen: "<c@x>" });
    expect(antwortKopf({ messageId: "<c@x>\r\nBcc: y@example.com", referenzen: "Bcc: <a@x>" })).toEqual({ inReplyTo: "<c@x>", referenzen: "<a@x> <c@x>" });
    expect(antwortKopf({ messageId: "kaputt", referenzen: "<a@x>" })).toEqual({ inReplyTo: null, referenzen: null });
    const lang = Array.from({ length: 50 }, (_, i) => `<${i}@x>`).join(" ");
    const kette = antwortKopf({ messageId: "<neu@x>", referenzen: lang }).referenzen!.split(" ");
    expect([kette.length, kette[0], kette.at(-1)]).toEqual([20, "<0@x>", "<neu@x>"]);
  });
  it("gleicher Faden nur bei gleichem Betreff", () => {
    expect([gleicherFaden("Re: Heizung", "Heizung"), gleicherFaden("AW: Re: Heizung", "Re: Heizung"), gleicherFaden("Re: Keller", "Heizung")]).toEqual([true, true, false]);
  });
  it("Zitat und Gerüst", () => {
    expect(zitat({ von: "Erika", datum: "01.12.2026", text: "eins\nzwei\n" })).toBe("Am 01.12.2026 schrieb Erika:\n> eins\n> zwei");
    expect(antwortText(null)).toMatch(/^Guten Tag,\n/);
  });
});

it("„Wird gesendet“ gilt nach fünf Minuten als unklar", () => {
  const versuchAm = new Date(1_000_000);
  const z = (nach: number) => mailZustand({ status: "WIRD_GESENDET", versuchAm }, versuchAm.getTime() + nach);
  expect([z(1000), z(HAENGT_NACH_MS + 1)]).toEqual(["WIRD_GESENDET", "UNKLAR"]);
  expect(mailZustand({ status: "GESENDET", versuchAm }, Infinity)).toBe("GESENDET");
});

describe("Texte", () => {
  const vermieter = [{ name: "Vera Vermieter", personenart: "PERSON" as const }];
  it("Schreiben: neutral, mit Anrede und Vermieter", () => {
    const m = schreibenMail({ vorgang: "Mahnschreiben:1", anrede: "Guten Tag Erika Muster,", einheit: "WE 12", vermieter });
    expect(m.betreff).toBe("Schreiben zu Ihrem Mietkonto – WE 12");
    expect(m.text).toContain("Guten Tag Erika Muster,\n\n");
    expect(m.text).toMatch(/Vera Vermieter$/);
    expect(m.text).not.toMatch(/€|Frist|Mahn|kündig/i);
    expect(schreibenName(null)).toBe("Schreiben zu Ihrem Mietverhältnis");
  });
  it("Auftrag: ohne Haken kein Wort zum Mieter; mit Haken Name und Telefon", () => {
    const basis = { angebot: false, kontaktName: "Rolf Rohr", ortName: "Lindenhof · WE 12", anschrift: { strasse: "Musterweg 1", plz: "12345", ort: "Musterstadt" }, raum: "Küche", titel: "Hahn tropft", beschreibung: "Bitte Dichtung tauschen.", wunschtermin: "11.01.2027", vorOrt: null, fotos: 2, vermieter };
    const ohne = auftragMail(basis).text;
    expect(ohne).toContain("Anschrift: Musterweg 1, 12345 Musterstadt\nOrt im Haus: Küche");
    expect(ohne).toContain("Gewünschter Termin: 11.01.2027");
    expect(ohne).toContain("2 Fotos hängen an.");
    expect(ohne).not.toMatch(/Vor Ort:|Mieter/);
    expect(auftragMail({ ...basis, vorOrt: [{ name: "Erika Muster", telefon: "0170 1" }] }).text).toContain("Vor Ort: Erika Muster (Telefon 0170 1).");
    expect(auftragMail({ ...basis, angebot: true }).text).toContain("ich bitte Sie um ein Angebot");
  });
});
