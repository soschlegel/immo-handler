// Schritte der Neuvermietung (Paket „gefuehrt“): Zustände, entfallende Schritte, Aktionen und was Betrachter sehen. Dazu Belegung, Standwechsel,
// Vertragsstand und Lücken des Vertrags.

import { describe, expect, it } from "vitest";
import { noetigerStand, standErreicht, standwechselText } from "@/lib/interessenten/standwechsel";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { SCHLUESSEL_FELD, vertragsLuecken } from "@/lib/mietvertrag/luecken";
import { vollstaendig } from "@/lib/mietvertrag/test-daten";
import { belegungsHinweis, type Nutzung } from "./belegung";
import { vertragsWeg, type VertragsLage } from "./vertragsweg";
import { neuvermietungsWeg, type WegDaten, type WegPerson, type WegSchrittId } from "./weg";

const tag = (s: string) => new Date(s);
const HEUTE = tag("2027-01-10");
const nele: WegPerson = { id: "i", name: "Nele Neu", version: 3, stand: "ANFRAGE", links: { jemals: false, gueltig: false, eingegangen: false, ungeprueft: false }, amt: { zahlt: false, schreiben: false, bescheid: false } };
const person = (stand: InteressentStand, o: Partial<WegPerson> = {}): WegPerson => ({ ...nele, stand, ...o });
const D: WegDaten = {
  seite: "neuvermietung",
  heute: HEUTE,
  bearbeiten: true,
  einheit: { id: "w", stellplatz: false, schluesselGepflegt: true },
  neuvermietung: { id: "n", offen: true, angebot: { kaltmieteCent: 70_000, kalteNebenkostenCent: 12_000, heizkostenCent: 8_000, haushaltsstromCent: null, kautionCent: 210_000, freiAb: tag("2027-02-01"), aufteilungPruefen: false }, exposeVorhanden: true, vermieterVollstaendig: true },
  interessenten: 0,
  person: null,
  vertragVonHand: false,
  bedingungen: { gespeichert: false, luecken: [] },
  belegung: null,
  mietverhaeltnis: null,
};
const mv = (o: Partial<NonNullable<WegDaten["mietverhaeltnis"]>> = {}): NonNullable<WegDaten["mietverhaeltnis"]> => ({ id: "m", beginn: tag("2027-02-01"), ende: null, vertrag: { stand: "fehlt" }, luecken: [], protokoll: null, ...o });
const uebernommen = (o: Partial<NonNullable<WegDaten["mietverhaeltnis"]>> = {}, seite: WegDaten["seite"] = "neuvermietung"): WegDaten => ({ ...D, seite, neuvermietung: { ...D.neuvermietung, offen: false }, bedingungen: { gespeichert: true, luecken: [] }, person: person("VERTRAG"), mietverhaeltnis: mv(o) });
const weg = (d: WegDaten) => neuvermietungsWeg(d)!;
const kurz = (d: WegDaten) => Object.fromEntries(weg(d).schritte.map((s) => [s.id, s.zustand]));
const schritt = (d: WegDaten, id: WegSchrittId) => weg(d).schritte.find((s) => s.id === id)!;
const href = (d: WegDaten, id: WegSchrittId) => {
  const a = schritt(d, id).aktion;
  return a?.art === "link" ? a.href : (a?.art ?? null);
};

describe("Weg an der Neuvermietung", () => {
  it("Anfang: Angebot steht, Interessent ist dran; was erst später geht, ist gesperrt und nennt den Grund", () => {
    expect(kurz(D)).toEqual({ angebot: "erledigt", interessenten: "dran", selbstauskunft: "offen", bedingungen: "offen", uebernahme: "gesperrt", mietvertrag: "gesperrt", uebergabe: "gesperrt" });
    expect(weg(D)).toMatchObject({ aktuell: "interessenten", von: 7 });
    expect(weg(D).schritte.map((s) => s.nr)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(href(D, "interessenten")).toBe("/interessenten/neu?wohnung=w&von=%2Fneuvermietungen%2Fn");
    for (const id of ["uebernahme", "mietvertrag", "uebergabe"] as const) expect(schritt(D, id).text.length).toBeGreaterThan(20);
  });

  it("Angebot unvollständig: jeder Punkt mit Sprung, die Aktion führt zum ersten; das Exposé hält nichts auf", () => {
    const n = D.neuvermietung;
    const ohneMiete = { ...D, neuvermietung: { ...n, vermieterVollstaendig: false, exposeVorhanden: false, angebot: { ...n.angebot, kaltmieteCent: null, aufteilungPruefen: true } } };
    expect(schritt(ohneMiete, "angebot")).toMatchObject({ zustand: "dran", aktion: { text: "Vermieter eintragen", href: "/eigentuemer" } });
    expect(schritt(ohneMiete, "angebot").punkte.map((p) => p.href)).toEqual(["/eigentuemer", "/neuvermietungen/n?formular=angebot", "/neuvermietungen/n?formular=angebot", "/wohnungen/w?reiter=expose"]);
    expect(schritt({ ...D, neuvermietung: { ...n, exposeVorhanden: false } }, "angebot")).toMatchObject({ zustand: "erledigt", punkte: [{ href: "/wohnungen/w?reiter=expose" }] });
    // Kaution über drei Monatsmieten fällt schon hier auf, nicht erst beim Erzeugen
    expect(schritt({ ...D, bedingungen: { gespeichert: true, luecken: [{ feld: "kaution.betrag", text: "Kaution: zu hoch" }] } }, "angebot")).toMatchObject({ zustand: "dran", punkte: [{ text: "Kaution: zu hoch" }] });
  });

  it("mehrere Interessenten ohne klare Wahl: Person auswählen; eine Person: Stand und Übernahme in einem Zug", () => {
    const mehrere = { ...D, interessenten: 3 };
    expect(kurz(mehrere)).toMatchObject({ interessenten: "erledigt", uebernahme: "offen" });
    expect(kurz(mehrere)).not.toHaveProperty("bescheid");
    expect(href(mehrere, "uebernahme")).toBe("/neuvermietungen/n#interessenten");
    const eine = { ...D, interessenten: 1, person: person("BESICHTIGT"), bedingungen: { gespeichert: true, luecken: [] } };
    expect(weg(eine).aktuell).toBe("uebernahme");
    expect(schritt(eine, "uebernahme").aktion).toEqual({ art: "auswahl", text: "Auswählen und übernehmen", interessentId: "i", version: 3, name: "Nele Neu", stand: "BESICHTIGT" });
    expect(href({ ...eine, person: person("AUSGEWAEHLT") }, "uebernahme")).toBe("/interessenten/i/uebernehmen");
  });

  it("Belegung: ohne Enddatum gesperrt mit Grund und Weg, sonst nur ein Hinweis", () => {
    const d = { ...D, interessenten: 1, person: person("AUSGEWAEHLT"), bedingungen: { gespeichert: true, luecken: [] } };
    const gesperrt = { ...d, belegung: { art: "selbstnutzung" as const, id: "s", text: "Selbst genutzt.", sperrt: true } };
    expect(schritt(gesperrt, "uebernahme")).toMatchObject({ zustand: "gesperrt", text: "Selbst genutzt.", aktion: { href: "/wohnungen/w?reiter=mietverhaeltnisse" } });
    expect(weg(gesperrt).aktuell).toBe("uebernahme");
    expect(href({ ...d, belegung: { art: "mietverhaeltnis", id: "alt", text: "x", sperrt: true } }, "uebernahme")).toBe("/mietverhaeltnisse/alt");
    expect(schritt({ ...d, belegung: { art: "mietverhaeltnis", id: "alt", text: "Endet später.", sperrt: false } }, "uebernahme")).toMatchObject({ zustand: "dran", punkte: [{ text: "Hinweis: Endet später.", href: null }] });
  });

  it("„Vertrag geschlossen“ von Hand: Neuvermietung abschließen", () => {
    const d = { ...D, vertragVonHand: true, bedingungen: { gespeichert: true, luecken: [] } };
    expect(schritt(d, "uebernahme")).toMatchObject({ zustand: "dran", aktion: { art: "abschluss" } });
    expect(href({ ...d, seite: "interessent", person: person("VERTRAG") }, "uebernahme")).toBe("/neuvermietungen/n");
  });

  it("Stellplatz: Bedingungen und Mietvertrag entfallen und zählen nicht", () => {
    const d = { ...D, einheit: { ...D.einheit, stellplatz: true }, interessenten: 1, person: person("WILL_ANMIETEN") };
    expect(kurz(d)).toMatchObject({ bedingungen: "entfaellt", mietvertrag: "entfaellt", uebernahme: "dran" });
    expect(weg(d).von).toBe(5);
    expect(schritt(d, "mietvertrag").nr).toBeNull();
    // nach der Übergabe ist der Weg zu Ende, auch ohne Mietvertrag
    const danach = { ...uebernommen({ protokoll: { id: "p", abgeschlossen: true } }), einheit: d.einheit };
    expect(neuvermietungsWeg(danach)).toBeNull();
  });

  it("ohne Vermietung beendet, abgesagt, Mietverhältnis beendet: kein Weg", () => {
    expect(neuvermietungsWeg({ ...D, neuvermietung: { ...D.neuvermietung, offen: false } })).toBeNull();
    expect(neuvermietungsWeg({ ...D, seite: "interessent", person: person("ABGESAGT") })).toBeNull();
    expect(neuvermietungsWeg(uebernommen({ ende: tag("2027-01-09") }))).toBeNull();
    expect(neuvermietungsWeg(uebernommen({ ende: HEUTE }))).not.toBeNull();
  });
});

describe("Weg am Interessenten", () => {
  const I: WegDaten = { ...D, seite: "interessent", interessenten: 2, person: person("ANFRAGE") };

  it("sein Teil: ohne den Schritt „Interessent“; kein Amt, also entfällt der Bescheid", () => {
    expect(kurz(I)).toEqual({ angebot: "erledigt", selbstauskunft: "offen", bedingungen: "dran", bescheid: "entfaellt", uebernahme: "offen", mietvertrag: "gesperrt", uebergabe: "gesperrt" });
    expect(weg(I).von).toBe(6);
  });

  it("Selbstauskunft ist freiwillig und nie von selbst dran; eingegangene Angaben sind es", () => {
    const links = (l: Partial<WegPerson["links"]>, stand: InteressentStand = "WILL_ANMIETEN") => ({ ...I, person: person(stand, { links: { ...nele.links, ...l } }) });
    expect(schritt(I, "selbstauskunft")).toMatchObject({ zustand: "offen", freiwillig: true, aktion: { href: "/interessenten/i?formular=interessentenlink-anmietung-neu" } });
    expect(schritt(links({ jemals: true, gueltig: true }), "selbstauskunft")).toMatchObject({ zustand: "offen", freiwillig: true, aktion: { text: "Links ansehen" } });
    expect(schritt(links({ jemals: true, eingegangen: true, ungeprueft: true }), "selbstauskunft")).toMatchObject({ zustand: "dran", aktion: { href: "/interessenten/i#eingaben" } });
    expect(schritt(links({ jemals: true, eingegangen: true }), "selbstauskunft").zustand).toBe("erledigt");
    // Ausgewählt, ohne je einen Link erzeugt zu haben: Es geht ohne Links
    expect(schritt(links({}, "AUSGEWAEHLT"), "selbstauskunft").zustand).toBe("entfaellt");
    expect(href(links({ jemals: true }, "AUSGEWAEHLT"), "selbstauskunft")).toBe("/interessenten/i?formular=interessentenlink-entscheidung-neu");
    expect(schritt({ ...I, neuvermietung: { ...I.neuvermietung, vermieterVollstaendig: false } }, "selbstauskunft")).toMatchObject({ zustand: "gesperrt", aktion: { href: "/eigentuemer" } });
  });

  it("Bedingungen: Zurück zur Person, Lücken mit Sprung zum Feld bzw. zu den Schlüsseln der Wohnung", () => {
    const von = "von=%2Finteressenten%2Fi";
    expect(href(I, "bedingungen")).toBe(`/neuvermietungen/n/bedingungen?${von}`);
    const luecken = [{ feld: SCHLUESSEL_FELD, text: "Zahl der Schlüssel" }, { feld: "zustand.art", text: "Zustand bei Übergabe" }, { feld: "mieter.0.name", text: "Mieter" }, { feld: "mietzeit.beginn", text: "Beginn" }, { feld: "vermieter.name", text: "Vermieter" }];
    const offen = { ...I, einheit: { ...I.einheit, schluesselGepflegt: false }, bedingungen: { gespeichert: false, luecken } };
    expect(schritt(offen, "bedingungen").punkte).toEqual([
      { text: "Zahl der Schlüssel an der Wohnung eintragen", href: `/wohnungen/w/bearbeiten?${von}#schluessel` },
      { text: "Zustand bei Übergabe", href: `/neuvermietungen/n/bedingungen?${von}#feld-zustand.art` },
    ]);
    // Gespeichert, aber unvollständig: bleibt dran; Schlüssel sind inzwischen an der Wohnung gepflegt
    const halb = { ...I, bedingungen: { gespeichert: true, luecken: luecken.slice(0, 1) } };
    expect(schritt(halb, "bedingungen")).toMatchObject({ zustand: "dran", aktion: { text: "Bedingungen ergänzen", href: `/neuvermietungen/n/bedingungen?${von}#feld-${SCHLUESSEL_FELD}` } });
    expect(schritt({ ...I, bedingungen: { gespeichert: true, luecken: luecken.slice(2) } }, "bedingungen").zustand).toBe("erledigt");
  });

  it("Amt zahlt: erst Mietangebot, dann Bescheid, dann Übernahme; sie bleibt dabei möglich", () => {
    const amt = (schreiben: boolean, bescheid: boolean): WegDaten => ({ ...I, bedingungen: { gespeichert: true, luecken: [] }, person: person("WILL_ANMIETEN", { amt: { zahlt: true, schreiben, bescheid } }) });
    expect(weg(amt(false, false))).toMatchObject({ aktuell: "bescheid", von: 7 });
    expect(href(amt(false, false), "bescheid")).toBe("/interessenten/i?formular=mietangebot-neu");
    expect(kurz(amt(false, false)).uebernahme).toBe("offen");
    expect(href(amt(true, false), "bescheid")).toBe("/interessenten/i?formular=bescheid-neu");
    expect(kurz(amt(true, true))).toMatchObject({ bescheid: "erledigt", uebernahme: "dran" });
  });
});

describe("Weg nach der Übernahme", () => {
  it("am Mietverhältnis nur noch Mietvertrag und Übergabe, bis beides erledigt ist", () => {
    const am = (o: Parameters<typeof mv>[0]) => uebernommen(o, "mietverhaeltnis");
    expect(kurz(am({}))).toEqual({ mietvertrag: "dran", uebergabe: "offen" });
    expect(schritt(am({}), "mietvertrag").aktion).toEqual({ art: "vertrag", text: "Mietvertrag erstellen", mietverhaeltnisId: "m" });
    expect(schritt(am({ vertrag: { stand: "entwurf", id: "v" }, luecken: [{ feld: "zahlung.iban", text: "IBAN" }] }), "mietvertrag")).toMatchObject({ punkte: [{ text: "IBAN", href: "/mietvertraege/v#feld-zahlung.iban" }], aktion: { text: "Entwurf fertigstellen", href: "/mietvertraege/v" } });
    expect(schritt(am({ vertrag: { stand: "erzeugt", id: "v" } }), "mietvertrag").aktion).toMatchObject({ text: "Vertrag senden", href: "/mietvertraege/v" });
    expect(href(am({ vertrag: { stand: "gesendet", id: "v" } }), "mietvertrag")).toBe("/mietvertraege/v?formular=vertragsexemplar-neu");
    const fertig = { vertrag: { stand: "fertig" as const, id: "v", grund: "unterschrieben" as const } };
    expect(kurz(am(fertig))).toEqual({ mietvertrag: "erledigt", uebergabe: "dran" });
    expect(href(am(fertig), "uebergabe")).toBe("/mietverhaeltnisse/m?reiter=vertrag#uebergaben");
    expect(href(am({ ...fertig, protokoll: { id: "p", abgeschlossen: false } }), "uebergabe")).toBe("/uebergaben/p");
    expect(neuvermietungsWeg(am({ ...fertig, protokoll: { id: "p", abgeschlossen: true } }))).toBeNull();
    // Übergabe schon abgeschlossen, Vertrag noch nicht: bleibt
    expect(kurz(am({ protokoll: { id: "p", abgeschlossen: true } }))).toEqual({ mietvertrag: "dran", uebergabe: "erledigt" });
  });

  it("30 Tage nach dem Einzug wird kein Protokoll mehr verlangt", () => {
    const d = { ...uebernommen({ vertrag: { stand: "fertig", id: null, grund: "dokument" } }), heute: tag("2027-03-03") };
    expect(kurz(d).uebergabe).toBe("dran");
    expect(neuvermietungsWeg({ ...d, heute: tag("2027-03-04") })).toBeNull();
  });

  it("an der Neuvermietung der ganze Weg; was mit der Übernahme verschwand, steht nicht mehr da", () => {
    expect(kurz(uebernommen())).toEqual({ angebot: "erledigt", interessenten: "erledigt", bedingungen: "erledigt", uebernahme: "erledigt", mietvertrag: "dran", uebergabe: "offen" });
    expect(kurz({ ...uebernommen(), bedingungen: { gespeichert: false, luecken: [] } }).bedingungen).toBe("entfaellt");
  });
});

it("ohne Recht zum Ändern: Stand ohne Aktionen und Sprünge, kein Schritt zum Amt", () => {
  const d = { ...D, bearbeiten: false, interessenten: 1, person: person("WILL_ANMIETEN", { amt: null }), neuvermietung: { ...D.neuvermietung, angebot: { ...D.neuvermietung.angebot, kaltmieteCent: null } } };
  const { schritte } = weg(d);
  expect(schritte.map((s) => s.id)).not.toContain("bescheid");
  for (const s of schritte) expect([s.aktion, ...s.punkte.map((p) => p.href)].filter(Boolean), s.id).toEqual([]);
  expect(schritt(d, "angebot").punkte).toEqual([{ text: "Kaltmiete", href: null }]);
});

describe("Belegung", () => {
  const n = (art: Nutzung["art"], beginn: string, ende: string | null): Nutzung => ({ art, id: art, beginn: tag(beginn), ende: ende ? tag(ende) : null });
  const text = (l: Nutzung[], ab: string | null) => belegungsHinweis(l, ab ? tag(ab) : null, HEUTE);

  it("sperrt nur, was ohne Ende läuft; Ende und Beginn auf den Tag", () => {
    expect(text([n("selbstnutzung", "2024-01-01", null)], null)).toMatchObject({ sperrt: true, art: "selbstnutzung", text: expect.stringContaining("seit 01.01.2024 selbst genutzt") });
    expect(text([n("mietverhaeltnis", "2024-01-01", null)], "2027-02-01")).toMatchObject({ sperrt: true, text: expect.stringContaining("hat kein Enddatum") });
    expect(text([n("mietverhaeltnis", "2024-01-01", "2027-01-31")], "2027-02-01")).toBeNull();
    expect(text([n("mietverhaeltnis", "2024-01-01", "2027-02-28")], "2027-02-01")).toMatchObject({ sperrt: false, text: expect.stringContaining("frühestens am 01.03.2027") });
    expect(text([n("mietverhaeltnis", "2024-01-01", "2027-02-28")], null)).toBeNull();
    expect(text([n("mietverhaeltnis", "2027-06-01", null)], "2027-02-01")).toMatchObject({ sperrt: false, text: expect.stringContaining("müsste vorher enden") });
  });
  it("was sperrt, geht vor", () => {
    expect(text([n("mietverhaeltnis", "2023-01-01", "2027-02-28"), n("selbstnutzung", "2024-01-01", null)], "2027-02-01")).toMatchObject({ art: "selbstnutzung", sperrt: true });
  });
});

it("Standwechsel in einem Zug: nur nach vorn, nie nach dem Ende", () => {
  expect(noetigerStand("BESICHTIGUNG", "ANFRAGE")).toBeNull();
  expect(noetigerStand("ANMIETUNG", "ANFRAGE")).toBe("WILL_ANMIETEN");
  expect(noetigerStand("ANMIETUNG", "AUSGEWAEHLT")).toBeNull();
  expect(noetigerStand("ENTSCHEIDUNG", "WILL_ANMIETEN")).toBe("AUSGEWAEHLT");
  for (const beendet of ["VERTRAG", "ABGESAGT", "ZURUECKGEZOGEN"] as const) expect(noetigerStand("ENTSCHEIDUNG", beendet)).toBeNull();
  expect(standErreicht("AUSGEWAEHLT", "WILL_ANMIETEN")).toBe(true);
  expect(standErreicht("WILL_ANMIETEN", "AUSGEWAEHLT")).toBe(false);
  expect(standwechselText("ANFRAGE", "WILL_ANMIETEN")).toMatch(/^Der Stand wechselt von „Anfrage“ auf „will anmieten“\. Das heißt: /);
});

it("Vertragsstand: unterschrieben vor erzeugt vor Entwurf vor Dokument", () => {
  const e = (id: string, status: "ENTWURF" | "ERZEUGT", o: Partial<VertragsLage["entwuerfe"][number]> = {}) => ({ id, status, erzeugtAm: status === "ERZEUGT" ? HEUTE : null, erinnerungAus: false, gesendet: false, ...o });
  const lage = (o: Partial<VertragsLage>): VertragsLage => ({ entwuerfe: [], unterschriften: [], dokumentVorhanden: false, ...o });
  const exemplar = (vermieter: boolean) => ({ id: "x", art: "VERTRAG" as const, dokumentId: "d", vermieterUnterschrieben: vermieter, mieterUnterschrieben: true, unterschriebenAm: HEUTE, erstelltAm: HEUTE, mietvertragsentwurfId: "a" });
  expect(vertragsWeg(lage({}))).toEqual({ stand: "fehlt" });
  expect(vertragsWeg(lage({ dokumentVorhanden: true }))).toMatchObject({ stand: "fertig", grund: "dokument" });
  expect(vertragsWeg(lage({ entwuerfe: [e("a", "ENTWURF")], dokumentVorhanden: true }))).toEqual({ stand: "entwurf", id: "a" });
  expect(vertragsWeg(lage({ entwuerfe: [e("neu", "ENTWURF"), e("a", "ERZEUGT")] }))).toEqual({ stand: "erzeugt", id: "a" });
  expect(vertragsWeg(lage({ entwuerfe: [e("a", "ERZEUGT", { gesendet: true })], unterschriften: [exemplar(false)] }))).toEqual({ stand: "gesendet", id: "a" });
  expect(vertragsWeg(lage({ entwuerfe: [e("a", "ERZEUGT", { erinnerungAus: true })] }))).toMatchObject({ stand: "fertig", grund: "abgeschaltet" });
  expect(vertragsWeg(lage({ entwuerfe: [e("a", "ERZEUGT")], unterschriften: [exemplar(true)] }))).toEqual({ stand: "fertig", id: "a", grund: "unterschrieben" });
});

it("Lücken des Vertrags: dieselbe Prüfung wie beim Erzeugen, Schlüsselzeilen zusammengefasst", () => {
  expect(vertragsLuecken(vollstaendig(), HEUTE)).toEqual([]);
  const a = vollstaendig((x) => {
    x.mietsache.schluessel = [{ art: "Haustür", anzahl: "" }, { art: "Keller", anzahl: "" }];
    x.zustand.art = "";
    x.kaution.betrag = "9.000,00";
  });
  const l = vertragsLuecken(a, HEUTE);
  expect(l.map((x) => x.feld).sort()).toEqual(["kaution.betrag", SCHLUESSEL_FELD, "zustand.art"]);
  expect(l.find((x) => x.feld === "zustand.art")!.text).toBe("Zustand bei Übergabe");
  expect(l.find((x) => x.feld === "kaution.betrag")!.text).toMatch(/^Kaution: .*drei Monatskaltmieten/);
});
