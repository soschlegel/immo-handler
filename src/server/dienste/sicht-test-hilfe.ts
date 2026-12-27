// Bestand für die Tests der eingeschränkten Sicht (Paket „zugang“). Nur in *.test.ts verwenden.
//
// Eigentümer „Erna Eigen“ (E) und „Fritz FREMDMARKE“ (F):
// - Eigenhof: ganz E (Anteil am Objekt), Einheit „E-1“ mit Mietverhältnis und Mieter Erik.
// - Fremdhof FREMDMARKE: ganz F, Einheit mit Mietverhältnis (Mieter Zacharias) und allem, was daran hängen kann.
// - Mischhaus: Objekt F, Einheit „Eigene Einheit“ mit eigenem Anteil E, Einheit „FREMDMARKE-W3b“ (erbt F) – für E eine
//   Hülle: Stammdaten lesbar, Einträge am Objekt und die fremde Einheit nicht.
// Die eingeschränkte Person „erna@zugang.test“ (Bearbeiter) handelt für E.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import * as abrechnungen from "./abrechnungen";
import * as aufgaben from "./aufgaben";
import * as buchungen from "./buchungen";
import * as darlehen from "./darlehen";
import * as abschreibungen from "./abschreibungen";
import * as dokumente from "./dokumente";
import * as eigentum from "./eigentum";
import * as eigentuemer from "./eigentuemer";
import * as eingang from "./eingang";
import * as energieausweise from "./energieausweise";
import * as expose from "./expose";
import * as grundsteuer from "./grundsteuer";
import * as hausverwaltungen from "./hausverwaltungen";
import * as kaufkandidaten from "./kaufkandidaten";
import * as kontakte from "./kontakte";
import * as mietvertraege from "./mietvertraege";
import * as mietverhaeltnisse from "./mietverhaeltnisse";
import * as nutzer from "./nutzer";
import * as selbstnutzungen from "./selbstnutzungen";
import * as szenarien from "./szenarien";
import * as uebergabeprotokolle from "./uebergabeprotokolle";
import * as vertraege from "./vertraege";
import * as wohnobjekte from "./wohnobjekte";
import * as wohnungen from "./wohnungen";
import * as zaehler from "./zaehler";
import * as zaehlerstaende from "./zaehlerstaende";

export const MARKE = "FREMDMARKE";
export const ERNA = "erna@zugang.test";

const datei = (name: string, text: string) => ({ name, inhalt: new TextEncoder().encode(text) });

/** Eingeschränkter Akteur „Erna“ (neues Objekt = neue Anfrage: Bereich wird frisch geladen). */
export function ernaAkteur(id: string, art: "sitzung" | "key" = "sitzung", scope: "READ" | "WRITE" = "WRITE"): Akteur {
  const nutzer = { id, email: ERNA, name: "Erna", rolle: "EDITOR" as const, eingeschraenkt: true };
  return art === "sitzung" ? { art, nutzer } : { art, nutzer, scope, keyPraefix: "immo_erna" };
}

async function objektMitEigentuemer(admin: Akteur, name: string, eigentuemerId: string, hausverwaltungId: string | null) {
  const o = await wohnobjekte.legeWohnobjektAn(admin, { name, strasse: "Weg 1", plz: "12345", ort: "Berlin", hausverwaltungId });
  await eigentum.setzeEigentumsanteile(admin, { wohnobjektId: o.id }, "", [{ eigentuemerId, anteil: "100" }]);
  return o;
}

export async function bauePruefbestand(admin: Akteur) {
  const E = await eigentuemer.legeEigentuemerAn(admin, { name: "Erna Eigen", anschrift: "Eigenweg 1", iban: null });
  const F = await eigentuemer.legeEigentuemerAn(admin, { name: `Fritz ${MARKE}`, anschrift: `${MARKE}-Allee 9`, email: "fritz@fremd.test" });
  const hvEigen = await hausverwaltungen.legeHausverwaltungAn(admin, { name: "HV Eigen" });
  const hvMisch = await hausverwaltungen.legeHausverwaltungAn(admin, { name: "HV Misch" });
  const hvFremd = await hausverwaltungen.legeHausverwaltungAn(admin, { name: `HV ${MARKE}`, email: "hv@fremd.test" });

  // Eigenhof (eigen)
  const o1 = await objektMitEigentuemer(admin, "Eigenhof", E.id, hvEigen.id);
  const w1 = await wohnungen.legeWohnungAn(admin, o1.id, { bezeichnung: "E-1" });
  const mv1 = await mietverhaeltnisse.legeMietverhaeltnisAn(admin, w1.id, { beginn: "2024-01-01", kaltmiete: "700", mieter: [{ name: "Erik Eigenmieter", email: "erik@eigen.test" }] });
  const dok1 = await dokumente.legeDokumentAn(admin, { kategorie: "RECHNUNG", wohnungId: w1.id, titel: "Eigene Rechnung" }, datei("eigen.txt", "Eigene Rechnung"));
  const bu1 = await buchungen.legeBuchungAn(admin, { wohnungId: w1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "100", datum: "2024-03-01", beschreibung: "Eigene Buchung" });

  // Fremdhof (fremd)
  const o2 = await objektMitEigentuemer(admin, `Fremdhof ${MARKE}`, F.id, hvFremd.id);
  const w2 = await wohnungen.legeWohnungAn(admin, o2.id, { bezeichnung: `${MARKE}-W2` });
  const mv2 = await mietverhaeltnisse.legeMietverhaeltnisAn(admin, w2.id, {
    beginn: "2024-01-01",
    kaltmiete: "900",
    notiz: `${MARKE} Notiz`,
    mieter: [{ name: `Zacharias ${MARKE}`, email: "zacharias@fremd.test" }],
  });
  const mieter2 = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mv2.id } });

  // Mischhaus (Hülle): Objekt F, eine Einheit E, eine fremd
  const o3 = await objektMitEigentuemer(admin, "Mischhaus", F.id, hvMisch.id);
  const w3a = await wohnungen.legeWohnungAn(admin, o3.id, { bezeichnung: "Eigene Einheit" });
  const w3b = await wohnungen.legeWohnungAn(admin, o3.id, { bezeichnung: `${MARKE}-W3b` });
  await eigentum.setzeEigentumsanteile(admin, { wohnungId: w3a.id }, "", [{ eigentuemerId: E.id, anteil: "100" }]);

  // Alles, was an fremden Orten hängen kann
  const fremd = {
    F,
    hvFremd,
    o2,
    w2,
    mv2,
    mieter2,
    w3b,
    kontaktObjekt: await kontakte.legeKontaktAn(admin, { rolle: "HAUSMEISTER", name: `Hausmeister ${MARKE}`, wohnobjektId: o2.id }),
    kontaktMv: await kontakte.legeKontaktAn(admin, { rolle: "BUERGE", name: `Bürge ${MARKE}`, mietverhaeltnisId: mv2.id }),
    hausgeld: await abrechnungen.legeAbrechnungAn(admin, w2.id, { art: "HAUSGELD", jahr: 2024, notiz: MARKE, ruecklageZufuehrung: "400" }),
    nebenkosten: await abrechnungen.legeAbrechnungAn(admin, w2.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: mv2.id }),
    // Paket „nebenkosten“: Hauskosten am fremden Objekt und am Objekt der Hülle (Einträge am Objekt)
    hauskosten: await db.hauskosten.create({ data: { wohnobjektId: o2.id, jahr: 2024, zeitraumVon: new Date("2024-01-01"), zeitraumBis: new Date("2024-12-31"), notiz: MARKE } }),
    hauskostenMisch: await db.hauskosten.create({ data: { wohnobjektId: o3.id, jahr: 2024, zeitraumVon: new Date("2024-01-01"), zeitraumBis: new Date("2024-12-31"), notiz: MARKE } }),
    // Paket „mietkonto“
    stufe: await db.mietstufe.findFirstOrThrow({ where: { mietverhaeltnisId: mv2.id } }),
    anpassung: await db.mietkontoAnpassung.create({
      data: { mietverhaeltnisId: mv2.id, monat: new Date("2024-03-01"), kaltmieteCent: 0, nebenkostenVorauszahlungCent: 0, grund: MARKE },
    }),
    dokW2: await dokumente.legeDokumentAn(admin, { kategorie: "RECHNUNG", wohnungId: w2.id, titel: `Rechnung ${MARKE}` }, datei("f1.txt", `${MARKE} Inhalt`)),
    dokO2: await dokumente.legeDokumentAn(admin, { kategorie: "SONSTIGES", wohnobjektId: o2.id, titel: `Objektdokument ${MARKE}` }, datei("f2.txt", MARKE)),
    dokMv: await dokumente.legeDokumentAn(admin, { kategorie: "KORRESPONDENZ", mietverhaeltnisId: mv2.id, titel: `Brief ${MARKE}` }, datei("f3.txt", MARKE)),
    // Einträge am Objekt der Hülle (Mischhaus) und an der fremden Einheit dort
    dokO3: await dokumente.legeDokumentAn(admin, { kategorie: "SONSTIGES", wohnobjektId: o3.id, titel: `Mischdokument ${MARKE}` }, datei("f4.txt", MARKE)),
    buO3: await buchungen.legeBuchungAn(admin, { wohnobjektId: o3.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "55", datum: "2024-04-01", beschreibung: `Misch ${MARKE}` }),
    buW3b: await buchungen.legeBuchungAn(admin, { wohnungId: w3b.id, art: "EINNAHME", kategorie: "MIETE", betrag: "66", datum: "2024-04-01", beschreibung: `W3b ${MARKE}` }),
    bu: await buchungen.legeBuchungAn(admin, { wohnungId: w2.id, mietverhaeltnisId: mv2.id, art: "EINNAHME", kategorie: "MIETE", betrag: "900", datum: "2024-02-01", beschreibung: `Miete ${MARKE}`, steuerrelevant: "true" }),
    dl: await darlehen.legeDarlehenAn(admin, { wohnungId: w2.id, bank: `Bank ${MARKE}`, betrag: "100000" }),
    // Paket „steuer“: Abschreibung, verteilte (Hausgeld oben mit Rücklage) Instandhaltung, Wirtschaftsplan
    afa: await abschreibungen.legeAbschreibungAn(admin, { wohnungId: w2.id, bezeichnung: `Kauf ${MARKE}`, bemessung: "100000", satz: "2", beginn: "2020-01-01" }),
    buVerteilt: await buchungen.legeBuchungAn(admin, { wohnungId: w2.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "3000", datum: "2023-04-01", verteilungJahre: "3", beschreibung: `Dach ${MARKE}` }),
    rp: await db.ruecklagenplan.create({ data: { wohnungId: w2.id, jahr: 2025, zufuehrungCent: 1, notiz: MARKE } }),
    gs: await grundsteuer.legeGrundsteuerAn(admin, { wohnungId: w2.id, jahr: "2024", betrag: "321", notiz: MARKE }),
    au: await aufgaben.legeAufgabeAn(admin, { wohnungId: w2.id, titel: `Aufgabe ${MARKE}` }),
    ve: await vertraege.legeVertragAn(admin, { wohnobjektId: o2.id, kategorie: "VERSICHERUNG", name: `Vertrag ${MARKE}` }),
    veOhne: await vertraege.legeVertragAn(admin, { kategorie: "SONSTIGE", name: `Übergreifend ${MARKE}` }),
    za: await zaehler.legeZaehlerAn(admin, { wohnungId: w2.id, art: "STROM", nummer: `${MARKE}-Z` }),
    sn: await selbstnutzungen.legeSelbstnutzungAn(admin, w3b.id, { beginn: "2023-01-01", ende: "2023-06-30", notiz: MARKE }),
    up: await uebergabeprotokolle.legeUebergabeprotokollAn(admin, mv2.id, { art: "EINZUG", anwesende: MARKE }),
    mve: await mietvertraege.legeMietvertragsentwurfAn(admin, mv2.id),
    ea: await energieausweise.legeEnergieausweisAn(admin, { wohnobjektId: o2.id, art: "BEDARF", notiz: MARKE }),
    ex: await expose.speichereExpose(admin, w2.id, 0, { ueberschrift: `Exposé ${MARKE}` }),
    // Paket „kaufrechner“: Szenario am fremden Objekt, fremder Kaufkandidat (ohne Eigentümer) mit Hauptszenario
    sz: await szenarien.legeSzenarioAn(admin, { wohnobjektId: o2.id, name: `Szenario ${MARKE}` }),
    email: await db.email.create({
      data: { gmailId: "g-fremd", threadId: "t", von: "hv@fremd.test", vonAdresse: "hv@fremd.test", an: "x", betreff: `Mail ${MARKE}`, datum: new Date("2024-05-01"), text: MARKE, wohnungId: w2.id },
    }),
    emailOffen: await db.email.create({
      data: { gmailId: "g-offen", threadId: "t2", von: "x@fremd.test", vonAdresse: "x@fremd.test", an: "y", betreff: `Offen ${MARKE}`, datum: new Date("2024-05-02"), text: MARKE },
    }),
  };
  const kand = await kaufkandidaten.legeKandidatAn(admin, { name: `Kandidat ${MARKE}`, strasse: "Weg 2", plz: "12345", ort: "Berlin", kaufpreis: "200000" });
  // Paket „kauf2“: Exposé und Vorschlag am fremden Kandidaten, Mietspiegel mit Vorschlag am fremden Objekt
  const kandExpose = await dokumente.legeDokumentAn(admin, { kategorie: "KAUFEXPOSE", wohnobjektId: kand.wohnobjekt.id, titel: `Exposé ${MARKE}` }, datei("e.txt", MARKE));
  const mietspiegel = await dokumente.legeDokumentAn(admin, { kategorie: "MIETSPIEGEL", wohnobjektId: o2.id, titel: `Mietspiegel ${MARKE}` }, datei("m.txt", MARKE));
  const exVorschlag = await db.auslesevorschlag.create({
    data: { art: "EXPOSE", quelle: "ASSISTENT", status: "OFFEN", wohnobjektId: kand.wohnobjekt.id, dokumentId: kandExpose.id, daten: { bezeichnung: `Angebot ${MARKE}`, kaufpreisCent: 1 } },
  });
  const vmVorschlag = await db.auslesevorschlag.create({
    data: { art: "VERGLEICHSMIETE", quelle: "KI", status: "OFFEN", wohnobjektId: o2.id, wohnungId: w2.id, dokumentId: mietspiegel.id, daten: { vonCent: 800, bisCent: 1000, mittelCent: null, quelle: MARKE, stand: null, zitat: null, hinweis: null } },
  });
  // Paket „kauf3“: Zustand, Unterlage, Besichtigung, Hinweis, Vorschläge und Protokoll am fremden Kandidaten
  const kid = kand.wohnobjekt.id;
  const kauf3 = {
    zustand: await db.bauteilZustand.create({ data: { wohnobjektId: kid, bauteil: "bad", zustand: "FAELLIG", notiz: MARKE } }),
    unterlage: await db.unterlage.create({ data: { wohnobjektId: kid, schluessel: "grundbuch", status: "LIEGT_VOR", notiz: MARKE } }),
    besichtigung: await db.besichtigung.create({ data: { wohnobjektId: kid, datum: new Date("2026-12-01"), teilnehmer: MARKE, positionen: [], fragen: [] } }),
    hinweis: await db.unterlagenHinweis.create({ data: { wohnobjektId: kid, art: "SONDERUMLAGE", text: `Dach ${MARKE}`, betragCent: 100 } }),
    saVorschlag: await db.auslesevorschlag.create({ data: { art: "SANIERUNG", quelle: "ASSISTENT", status: "OFFEN", wohnobjektId: kid, daten: { bauteile: [{ bauteil: "bad", zustand: "GUT", begruendung: MARKE, fundstelle: MARKE, sicherheit: "HOCH" }], hinweis: null } } }),
    wegVorschlag: await db.auslesevorschlag.create({ data: { art: "WEG_PRUEFUNG", quelle: "KI", status: "OFFEN", wohnobjektId: kid, daten: { funde: [{ art: "STREIT", text: MARKE, zitat: MARKE }], hinweis: null } } }),
    protokoll: await dokumente.legeDokumentAn(admin, { kategorie: "PROTOKOLL", wohnobjektId: kid, titel: `Protokoll ${MARKE}` }, datei("p.txt", MARKE)),
  };
  const zs = await zaehlerstaende.legeZaehlerstandAn(admin, fremd.za.id, { datum: "2024-01-01", stand: "1", notiz: MARKE });
  // Paket „kaution“: Kaution, Bewegung und Mahnschreiben am fremden Mietverhältnis
  const kaution = {
    kautionFremd: await db.kaution.create({ data: { mietverhaeltnisId: fremd.mv2.id, bank: `Bank ${MARKE}`, konto: MARKE } }),
    kautionsbewegung: await db.kautionsbewegung.create({ data: { mietverhaeltnisId: fremd.mv2.id, datum: new Date("2024-01-01"), art: "EINZAHLUNG", betragCent: 100, text: MARKE } }),
    // Paket „kuendigung“
    kuendigung: await db.kuendigung.create({ data: { mietverhaeltnisId: fremd.mv2.id, von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: new Date("2024-03-04"), grund: MARKE } }),
    aufhebungsvertrag: await db.aufhebungsvertrag.create({ data: { mietverhaeltnisId: fremd.mv2.id, angaben: {}, vorlageVersion: "1.0", status: "ERZEUGT" } }),
    mahnschreiben: await db.mahnschreiben.create({ data: { mietverhaeltnisId: fremd.mv2.id, art: "ERINNERUNG", datum: new Date("2024-02-10"), fristBis: new Date("2024-02-20"), rueckstandCent: 100 } }),
  };
  // Paket „mieterhoehung“: Verlangen am fremden Mietverhältnis
  const erhoehung = { mieterhoehung: await db.mieterhoehung.create({ data: { mietverhaeltnisId: fremd.mv2.id, art: "VERGLEICHSMIETE", datum: new Date("2024-02-10"), zugangAngenommen: new Date("2024-02-13"), wirksamAb: new Date("2024-05-01"), fristBis: new Date("2024-04-30"), bisherCent: 100, neuCent: 110, grundlage: { notiz: MARKE } } }) };
  // Paket „vertrag“: unterschriebenes Exemplar (extern erstellter Vertrag) am fremden Mietverhältnis
  const vertrag = {
    vertragsdokument: await db.vertragsunterschrift.create({
      data: { mietverhaeltnisId: fremd.mv2.id, art: "VERTRAG", dokumentId: fremd.dokMv.id, unterschriebenAm: new Date("2024-01-01"), vermieterUnterschrieben: true, mieterUnterschrieben: true, notiz: MARKE },
    }),
  };
  // Paket „schaeden“
  const schaden = await db.schaden.create({
    data: { titel: `Schaden ${MARKE}`, beschreibung: MARKE, wohnungId: fremd.w2.id, mietverhaeltnisId: fremd.mv2.id, gemeldetVon: "MIETERBEREICH", gemeldetAm: new Date("2024-03-04"), verlauf: { create: { nachStatus: "GEMELDET", notiz: MARKE } } },
  });
  const schadenFoto = await db.schadenFoto.create({ data: { schadenId: schaden.id, vomMieter: true, dateiname: "foto-1.jpg", mimeTyp: "image/jpeg", groesse: 5, sha256: "6".repeat(64), reihenfolge: 1 } });
  // Paket „interessenten“: mit Eingaben, Nachweis, Link; dazu ein offener Link der fremden Einheit
  const neuvermietung = await db.neuvermietung.create({ data: { wohnungId: fremd.w2.id, begonnenAm: new Date("2024-03-04"), kaltmieteCent: 1, notiz: MARKE } });
  const interessent = await db.interessent.create({ data: { wohnungId: fremd.w2.id, neuvermietungId: neuvermietung.id, stand: "AUSGEWAEHLT", standSeit: new Date("2024-03-04"), notiz: MARKE, iban: MARKE, personen: { create: { reihenfolge: 0, vorname: "Ines", name: MARKE } }, verlauf: { create: { nachStand: "ANFRAGE", notiz: MARKE } } } });
  const spaeter = new Date(Date.now() + 86_400_000);
  const interessentLink = await db.interessentLink.create({ data: { wohnungId: fremd.w2.id, interessentId: interessent.id, phase: "ENTSCHEIDUNG", tokenHash: "8".repeat(64), einstellungen: {}, laeuftAbAm: spaeter, angaben: { gruende: MARKE, personen: [] }, angabenAm: new Date() } });
  const offenerLink = await db.interessentLink.create({ data: { wohnungId: fremd.w2.id, phase: "BESICHTIGUNG", tokenHash: "9".repeat(64), einstellungen: {}, laeuftAbAm: spaeter } });
  const interessentSchreiben = await db.interessentSchreiben.create({ data: { interessentId: interessent.id, art: "MIETANGEBOT", dateiname: `${MARKE}.pdf`, groesse: 1, sha256: "7".repeat(64) } });
  const nachweis = await db.interessentUnterlage.create({ data: { interessentId: interessent.id, linkId: interessentLink.id, art: "EINKOMMEN", dateiname: `${MARKE}.pdf`, mimeTyp: "application/pdf", groesse: 5, sha256: "5".repeat(64) } });
  const foto = await db.protokollFoto.create({ data: { protokollId: fremd.up.id, dateiname: "f.jpg", mimeTyp: "image/jpeg", groesse: 5, sha256: "2".repeat(64), reihenfolge: 1 } });
  const eingangAdmin = await eingang.legeInEingangAb(admin, [datei(`${MARKE}.txt`, MARKE)], { titel: `Eingang ${MARKE}` });

  // Erna: eingeschränkte Bearbeiterin für E (über ihre Einladung)
  // Paket „mailversand“: ein fremder Entwurf je Bezug, eine gesendete und eine unklare E-Mail; dazu eine Testnachricht ohne Bezug
  const mailBasis = { an: ["zacharias@fremd.test"], betreff: `${MARKE} Betreff`, text: `${MARKE} Text` };
  const mail = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "SCHREIBEN", mietverhaeltnisId: mv2.id, anhaenge: { create: { dokumentId: fremd.dokW2.id, name: "x.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } } } });
  const mailSchaden = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "AUFTRAG", schadenId: schaden.id } });
  const mailAntwort = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "ANTWORT", emailId: fremd.email.id } });
  const mailUnklar = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "SCHREIBEN", mietverhaeltnisId: mv2.id, status: "UNKLAR", versuchAm: new Date(), anhaenge: { create: { dokumentId: fremd.dokW2.id, name: "x.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } } } });
  // Paket „pdfversand“
  const mailInteressent = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "INTERESSENT", interessentId: interessent.id, anhaenge: { create: { interessentSchreibenId: interessentSchreiben.id, name: "x.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } } } });
  const mailDokument = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "DOKUMENT", wohnungId: fremd.w2.id, status: "UNKLAR", versuchAm: new Date(), anhaenge: { create: { dokumentId: fremd.dokW2.id, name: "x.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } } } });
  const mailObjekt = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "DOKUMENT", wohnobjektId: o2.id } });
  const mailTest = await db.ausgehendeMail.create({ data: { ...mailBasis, art: "TEST" } });
  // Versandweg des fremden Eigentümers, Standard an seinem Objekt und am Mischhaus
  const versandweg = await db.versandweg.create({ data: { eigentuemerId: F.id, bezeichnung: `SMTP ${MARKE}`, art: "SMTP", smtpHost: "smtp.fremd.example", smtpPort: 465, smtpSicherheit: "TLS", smtpAdresse: "fremd@fremd.test", smtpBenutzer: MARKE } });
  // Paket „unterschrift“: Unterschriftsbild des fremden Eigentümers (nur die Zeile)
  await db.unterschriftsbild.create({ data: { eigentuemerId: F.id, sha256: MARKE, breite: 300, hoehe: 100 } });
  for (const o of [o2, o3]) await db.objektVersandweg.create({ data: { wohnobjektId: o.id, versandwegId: versandweg.id, bezeichnung: versandweg.bezeichnung } });
  await nutzer.ladeEin(admin, { email: ERNA, rolle: "EDITOR", eingeschraenkt: true, eigentuemerIds: [E.id] });
  const u = await db.user.create({ data: { email: ERNA, name: "Erna", rolle: "EDITOR" } });

  const fremdeIds = new Set<string>([
    F.id,
    hvFremd.id,
    o2.id,
    w2.id,
    mv2.id,
    mieter2.id,
    w3b.id,
    zs.id,
    foto.id,
    schaden.id,
    schadenFoto.id,
    mail.id,
    mailSchaden.id,
    mailAntwort.id,
    mailUnklar.id,
    mailTest.id,
    mailInteressent.id,
    mailDokument.id,
    mailObjekt.id,
    versandweg.id,
    interessent.id,
    neuvermietung.id,
    interessentSchreiben.id,
    interessentLink.id,
    offenerLink.id,
    nachweis.id,
    eingangAdmin.angelegt[0],
    kand.wohnobjekt.id,
    kand.wohnung.id,
    kand.szenario.id,
    kandExpose.id,
    mietspiegel.id,
    exVorschlag.id,
    vmVorschlag.id,
    ...Object.values(kauf3).map((x) => x.id),
    ...Object.values(kaution).map((x) => x.id),
    erhoehung.mieterhoehung.id,
    ...Object.values(vertrag).map((x) => x.id),
    ...Object.values(fremd).map((x) => (x as { id: string }).id),
  ]);
  return {
    eigen: { E, hvEigen, o1, w1, mv1, dok1, bu1, o3, w3a, hvMisch },
    fremd: { ...fremd, ...kaution, ...erhoehung, ...vertrag, zs, foto, schaden, schadenFoto, mail, mailSchaden, mailAntwort, mailUnklar, mailTest, mailInteressent, mailDokument, mailObjekt, versandweg, neuvermietung, interessentSchreiben, interessent, interessentLink, offenerLink, nachweis, eingangId: eingangAdmin.angelegt[0], kand: kand.wohnobjekt, kandSz: kand.szenario, kandExpose, mietspiegel, exVorschlag, vmVorschlag, ...kauf3 },
    fremdeIds,
    erna: ernaAkteur(u.id),
    ernaId: u.id,
  };
}

export type Pruefbestand = Awaited<ReturnType<typeof bauePruefbestand>>;

/** Fremdes in einer Antwort: Ids und die Marke in der serialisierten Form. */
export function fremdesIn(antwort: unknown, fremdeIds: Set<string>): string[] {
  const text = JSON.stringify(antwort) ?? "";
  const funde = [...fremdeIds].filter((id) => text.includes(id));
  if (text.includes(MARKE)) funde.push(MARKE);
  return funde;
}

/** Fingerabdruck des Bestands (Zeilen und Versionen), um „keine Änderung“ zu prüfen. */
export async function fingerabdruck(): Promise<string> {
  const zeilen = await db.$queryRawUnsafe<{ t: string; n: bigint; v: bigint | null }[]>(
    ["Wohnobjekt", "Wohnung", "Mietverhaeltnis", "Mieter", "Kontakt", "Abrechnung", "Dokument", "Email", "Buchung", "Darlehen", "Grundsteuer", "Aufgabe", "Vertrag", "Zaehler", "Zaehlerstand", "Uebergabeprotokoll", "Mietvertragsentwurf", "Energieausweis", "Expose", "Selbstnutzung", "Hausverwaltung", "Eigentuemer", "Szenario", "Auslesevorschlag", "BauteilZustand", "Besichtigung", "Unterlage", "UnterlagenHinweis", "RichtwertAnpassung", "Mietstufe", "MietkontoAnpassung", "Vertragsunterschrift", "Mietanpassung", "Mieterhoehung", "Kuendigung", "Aufhebungsvertrag", "Schaden", "Interessent", "MieterBankverbindung", "AusgehendeMail", "Versandweg", "ObjektVersandweg"]
      .map((t) => `SELECT '${t}' AS t, count(*) AS n, sum(version) AS v FROM "${t}"`)
      .join(" UNION ALL "),
  );
  const extra = await Promise.all([db.eigentumsanteil.count(), db.mieterZugang.count(), db.mieterEinladung.count(), db.protokollFoto.count(), db.schadenVerlauf.count(), db.kontaktObjekt.count(), db.schadenFoto.count(), db.interessentPerson.count(), db.interessentLink.count(), db.interessentUnterlage.count(), db.interessentVerlauf.count(), db.eingangsDatei.count(), db.job.count()]);
  return JSON.stringify([zeilen.map((z) => `${z.t}:${z.n}:${z.v}`), extra]);
}
