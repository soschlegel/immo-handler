// „Als Mieter übernehmen“ (Paket „interessenten“): Aus einem ausgewählten Interessenten entsteht nach einer Prüfmaske ein
// Mietverhältnis mit Mietern, Bankverbindung, Notfallkontakt und der Aufgabe zur Wohnungsgeberbestätigung – alles in einer Transaktion
// über die vorhandenen Dienste. Nur ab EDITOR in der Web-Oberfläche.
//
// Was wohin geht (Entscheidungen des Eigentümers vom 25.12.2026):
// - Geburtsdatum und bisherige Anschrift: Felder am Mieter (für den Mietvertrag), Kontaktdaten und Anrede wie bisher.
// - Antworten der Selbstauskunft: eine Niederschrift als geschütztes Dokument am Mietverhältnis (src/lib/interessenten/selbstauskunft.ts).
// - Nachweise: geschützte Dokumente am Mietverhältnis mit Löschdatum, Vorgabe ein Jahr nach Mietbeginn; je Nachweis änderbar oder abwählbar.
// - Das zuletzt erzeugte Mietangebot (Paket „neuvermietung“): gewöhnliches Dokument am Mietverhältnis als Beleg, was vorgelegt wurde; nicht für
//   Mieter freigegeben, abwählbar. Ältere Mietangebote und der Vertragsentwurf werden gelöscht. Bewusst ohne den AuditLog-Eintrag „erzeugen“: Der
//   machte es zu einem Schreiben der App an die Mieter; senden lässt es sich wie jedes Dokument (Paket „pdfversand“).
//   Die E-Mails an den Interessenten verschwinden mit seinen Kontaktdaten.
// - Am Interessenten bleiben Name, Stand, Verlauf und der Verweis; abgewählte Nachweise dort bis zu ihrer Löschung (Vorgabe vier Wochen).
// Geschützt heißt: nie für Mieter, keine Texterkennung, KI oder Suche, Inhalt nie über REST/MCP (dokumente.ts).
//
// Nutzt pdfkit: nicht aus Dateien importieren, die der Worker lädt.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt, heute, leseDatum } from "@/lib/datum";
import { MELDUNG_IM_EINGANG } from "@/lib/im-eingang";
import { leseBedingungen } from "@/lib/mietvertrag/bedingungen";
import { PRUEFDATEN_WOCHEN_VORGABE, UNTERLAGE_TEXT, type InteressentStand } from "@/lib/interessenten/arten";
import { nachweisFrist, personName, pruefdatenFrist } from "@/lib/interessenten/regeln";
import { selbstauskunft, SELBSTAUSKUNFT_VORLAGE, type Niederschrift } from "@/lib/interessenten/selbstauskunft";
import { einheitText } from "@/lib/nutzung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { geltendeEingaben, kennzeichen, ladeLinks, ladeStammdaten } from "@/server/interessenten/laden";
import { ladeAngebot, schliesseInTx, sperreNeuvermietung } from "@/server/neuvermietung/angebot";
import { ladeBelegungsHinweis } from "@/server/neuvermietung/belegung";
import { leereInteressent } from "@/server/interessenten/speichern";
import { selbstauskunftPdf } from "@/server/pdf/selbstauskunft";
import { legeDateiAb, sha256 } from "@/server/speicher";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { MELDUNG_NEUVERMIETUNG_ZU, UNBEKANNT_INTERESSENT, verlangeInteressent, wechsleStandInTx } from "./interessenten";
import { uebernahmeZusatzSchema } from "./interessenten-schemata";
import { setzeMieterBankInTx } from "./mieter-bank";
import { legeMietverhaeltnisAnInTx } from "./mietverhaeltnisse";
import { mietverhaeltnisSchema } from "./schemata";
import { legeWgbAufgabeAnInTx } from "./wgb-aufgabe";

/** Eingaben und Nachweise, wie sie jetzt sind, mit Kennzeichen: Kommt bis zum Absenden etwas dazu, wird nichts übernommen. */
async function ladeStand(client: Tx | typeof db, id: string, stand: InteressentStand) {
  const eingaben = geltendeEingaben(await ladeLinks(client, id, stand));
  const unterlagen = await client.interessentUnterlage.findMany({
    where: { interessentId: id },
    select: { id: true, art: true, dateiname: true, mimeTyp: true, groesse: true, sha256: true, erstelltAm: true, imEingang: true },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  const mietangebot = await client.interessentSchreiben.findFirst({
    where: { interessentId: id, art: "MIETANGEBOT" },
    select: { id: true, dateiname: true, groesse: true, sha256: true, gueltigBis: true, erstelltAm: true, mitUnterschriftsbild: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "desc" }],
  });
  return { eingaben, unterlagen, mietangebot, kennzeichen: [kennzeichen(0, eingaben), ...unterlagen.map((u) => u.id), ...(mietangebot ? [mietangebot.id] : [])].join("|") };
}

async function baueNiederschrift(wohnungId: string, s: Awaited<ReturnType<typeof ladeStand>>): Promise<Niederschrift | null> {
  const w = await db.wohnung.findUniqueOrThrow({ where: { id: wohnungId }, select: { art: true, bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } } });
  const a = mietsacheAnschrift(w, w.wohnobjekt);
  const zu = (l: (typeof s.eingaben)[number]) => ({ einstellungen: l.einstellungen, linkVom: l.erstelltAm, gespeichertAm: l.angabenAm!, fassungen: l.angabenFassung });
  let anmietung = null;
  let entscheidung = null;
  for (const l of s.eingaben) {
    if (l.angaben?.phase === "ANMIETUNG") anmietung = { ...zu(l), daten: l.angaben.daten };
    if (l.angaben?.phase === "ENTSCHEIDUNG") entscheidung = { ...zu(l), daten: l.angaben.daten };
  }
  return selbstauskunft({ mietsache: `${einheitText(w.art)} ${w.bezeichnung}, ${a.strasse}, ${a.plz} ${a.ort}`, anmietung, entscheidung, nachweise: s.unterlagen.map((u) => ({ art: u.art, hochgeladenAm: u.erstelltAm })) });
}

export const MELDUNG_NICHT_AUSGEWAEHLT = "Als Mieter übernehmen geht erst, wenn der Stand „ausgewählt“ ist.";

/** Vorbelegung der Prüfmaske. */
export async function uebernahmeVorgaben(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const x = await db.interessent.findUnique({
    where: { id },
    select: { id: true, version: true, stand: true, wohnungId: true, wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } } },
  });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  const { personen, ...s } = await ladeStammdaten(db, id);
  const jetzt = await ladeStand(db, id, x.stand);
  const { angebot, neuvermietungId } = await ladeAngebot(db, x.wohnungId);
  const offen = neuvermietungId ? await db.neuvermietung.findUnique({ where: { id: neuvermietungId, abgeschlossenAm: null }, select: { vertragsbedingungen: true } }) : null;
  const bedingungen = leseBedingungen(offen?.vertragsbedingungen);
  const beginn = leseDatum(bedingungen?.mietzeit.beginn ?? "") ?? angebot.freiAb;
  return {
    ...x,
    /** Paket „gefuehrt“: was dem Beginn im Weg steht; verbindlich prüft es das Anlegen */
    belegung: await ladeBelegungsHinweis(db, x.wohnungId, beginn),
    /** Paket „hausstrom“: Der Vertrag regelt den Strom der Wohnung; er steckt dann in der einen Vorauszahlung des Mietverhältnisses */
    stromImVertrag: bedingungen?.strom.aktiv ?? false,
    /** Vorschlag für Miete, Vorauszahlung, Kaution und Beginn */
    angebot,
    /** Mietbeginn laut Vertragsbedingungen, sonst „frei ab“ (Paket „bedingungen“) */
    beginn,
    mieter: personen.map((p) => ({ name: personName(p), email: p.email, telefon: p.telefon, anrede: p.anrede, nachname: p.name, geburtsdatum: p.geburtsdatum, bisherigeAnschrift: p.anschrift })),
    nachweise: jetzt.unterlagen.map((u) => ({ id: u.id, art: u.art, typ: u.mimeTyp === "application/pdf" ? "PDF" : "Foto", hochgeladenAm: u.erstelltAm })),
    mietangebot: jetzt.mietangebot && { erzeugtAm: jetzt.mietangebot.erstelltAm, gueltigBis: jetzt.mietangebot.gueltigBis },
    selbstauskunft: jetzt.eingaben.some((l) => l.phase !== "BESICHTIGUNG"),
    gezeigt: jetzt.kennzeichen,
    personen: s.erwachsene === null ? null : s.erwachsene + (s.kinder ?? 0),
    ...s,
  };
}

export async function uebernimmAlsMieter(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<{ mietverhaeltnisId: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  const z = pruefe(uebernahmeZusatzSchema, eingabe);
  const vorab = await db.interessent.findUnique({ where: { id }, select: { wohnungId: true, neuvermietungId: true, stand: true } });
  if (!vorab) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: vorab.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  if (vorab.stand !== "AUSGEWAEHLT") throw new RegelFehler(MELDUNG_NICHT_AUSGEWAEHLT);
  const vorher = await ladeStand(db, id, vorab.stand);
  if (z.gezeigt !== undefined && z.gezeigt !== vorher.kennzeichen) throw new KonfliktFehler();
  // Das PDF entsteht vor der Transaktion; darin wird geprüft, dass sich seitdem nichts geändert hat.
  const schrift = await baueNiederschrift(vorab.wohnungId, vorher);
  const pdf = schrift ? await selbstauskunftPdf(schrift) : null;
  const pdfHash = pdf ? sha256(pdf) : null;
  try {
    const { schreiben, ...ergebnis } = await db.$transaction(
      async (tx) => {
        await sperreNeuvermietung(tx, vorab.neuvermietungId);
        await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;
        const x = await verlangeInteressent(tx, akteur, id);
        if (x.stand !== "AUSGEWAEHLT") throw new RegelFehler(MELDUNG_NICHT_AUSGEWAEHLT);
        if (x.version !== version) throw new KonfliktFehler();
        if (x.neuvermietung?.abgeschlossenAm) throw new RegelFehler(MELDUNG_NEUVERMIETUNG_ZU);
        const jetzt = await ladeStand(tx, id, x.stand);
        if (jetzt.kennzeichen !== vorher.kennzeichen) throw new KonfliktFehler();
        const mv = await legeMietverhaeltnisAnInTx(tx, akteur, x.wohnungId, daten);
        if (z.iban) await setzeMieterBankInTx(tx, akteur, mv.id, { iban: z.iban, kontoinhaber: z.kontoinhaber });
        if (z.notfallName) {
          const kontakt: Prisma.KontaktUncheckedCreateInput = {
            rolle: "ANGEHOERIGE",
            bezeichnung: ["Notfallkontakt", z.notfallBeziehung].filter(Boolean).join(", "),
            name: z.notfallName,
            telefon: z.notfallTelefon,
            mietverhaeltnisId: mv.id,
          };
          const k = await tx.kontakt.create({ data: kontakt, select: { id: true } });
          await auditEintrag(tx, akteur, "anlegen", "Kontakt", k.id, { mietverhaeltnisId: mv.id, rolle: "ANGEHOERIGE" });
        }
        if (z.wgbAufgabe) await legeWgbAufgabeAnInTx(tx, akteur, mv);
        const amMv = (titel: string, datum: Date) => pruefeNeuesDokument({ titel, kategorie: "SONSTIGES", datum: datumZuEingabe(datum), mietverhaeltnisId: mv.id });
        if (schrift && pdf && pdfHash) {
          await sperreDatei(tx, pdfHash);
          await legeDateiAb(pdf);
          const dok = await erzeugeDokument(tx, akteur, amMv(schrift.titel, schrift.datum), { hash: pdfHash, dateiname: `Selbstauskunft_${datumZuEingabe(schrift.datum)}.pdf`, mimeTyp: "application/pdf", groesse: pdf.length }, { herkunft: "Selbstauskunft" }, { loeschenAb: null });
          await auditEintrag(tx, akteur, "erzeugen", "Selbstauskunft", mv.id, { dokumentId: dok.id, vorlage: `Selbstauskunft ${SELBSTAUSKUNFT_VORLAGE.version}`, groesse: pdf.length });
        }
        const wahl = new Map(z.nachweise.map((n) => [n.id, n]));
        const uebernommen = jetzt.unterlagen.filter((u) => wahl.get(u.id)?.wahl !== "NICHT");
        if (uebernommen.some((u) => u.imEingang)) throw new RegelFehler(MELDUNG_IM_EINGANG);
        for (const u of uebernommen) {
          const w = wahl.get(u.id);
          const loeschenAb = w?.wahl === "OHNE" ? null : w?.wahl === "DATUM" ? w.loeschenAb : nachweisFrist(mv.beginn);
          await sperreDatei(tx, u.sha256);
          // Dieselbe Datei: Sie wechselt nur den Verweis und wird nicht kopiert.
          await erzeugeDokument(tx, akteur, amMv(`${UNTERLAGE_TEXT[u.art]} vom ${formatiereZeitpunkt(u.erstelltAm).slice(0, 10)}`, u.erstelltAm), { hash: u.sha256, dateiname: u.dateiname, mimeTyp: u.mimeTyp, groesse: u.groesse }, { herkunft: `Interessent:${id}` }, { loeschenAb });
        }
        await tx.interessentUnterlage.deleteMany({ where: { id: { in: uebernommen.map((u) => u.id) } } });
        if (jetzt.mietangebot && z.mietangebot === "UEBERNEHMEN") {
          const a = jetzt.mietangebot;
          const tag = heute(a.erstelltAm);
          const neu = pruefeNeuesDokument({ titel: `Mietangebot vom ${formatiereDatum(tag)}`, kategorie: "KORRESPONDENZ", datum: datumZuEingabe(tag), mietverhaeltnisId: mv.id });
          // Dieselbe Datei: Das Dokument verweist auf sie, bevor `leereInteressent` den alten Verweis löscht.
          await sperreDatei(tx, a.sha256);
          const dok = await erzeugeDokument(tx, akteur, neu, { hash: a.sha256, dateiname: a.dateiname, mimeTyp: "application/pdf", groesse: a.groesse }, { herkunft: `Interessent:${id}` });
          // Paket „unterschrift“: Der Vermerk zieht mit um, sonst gälten die Sperren für Keys und KI nicht mehr.
          if (a.mitUnterschriftsbild) await tx.dokument.update({ where: { id: dok.id }, data: { mitUnterschriftsbild: true } });
        }
        const rest = jetzt.unterlagen.length - uebernommen.length;
        await wechsleStandInTx(tx, akteur, x, "VERTRAG", { daten: { mietverhaeltnisId: mv.id, pruefdatenLoeschenAb: rest ? pruefdatenFrist(heute(), z.pruefdatenWochen ?? PRUEFDATEN_WOCHEN_VORGABE) : null } });
        const schreiben = await leereInteressent(tx, id, rest > 0);
        // Paket „neuvermietung“: vermietet, der offene Link der Einheit gilt nicht mehr; die übrigen Interessenten bleiben bis zur Absage.
        if (x.neuvermietungId) await schliesseInTx(tx, akteur, x.neuvermietungId, { abschluss: "VERMIETET", mietverhaeltnisId: mv.id });
        return { mietverhaeltnisId: mv.id, schreiben };
      },
      { timeout: 30_000 },
    );
    for (const hash of schreiben) await raeumeDateiAuf(hash);
    return ergebnis;
  } catch (fehler) {
    if (pdfHash) await raeumeDateiAuf(pdfHash);
    throw fehler;
  }
}
