// Mietinteressenten einer Einheit (Paket „interessenten“): lesen, anlegen, Stammdaten, Stand mit Verlauf. Regeln:
// src/lib/interessenten/. Eingaben übernehmen: interessenten-vorschlaege.ts, Links: interessenten-links.ts, Löschen: interessenten-loeschen.ts, Nachweise der Verwaltung: interessenten-nachweise.ts, „Als Mieter
// übernehmen“: interessenten-uebernahme.ts, öffentlicher Weg: interessentenportal.ts.
//
// Rechte: lesen ab VIEWER an Einheiten im Bereich, ändern ab EDITOR. Eingaben der Links, Bankverbindung, Geburtsdaten und die Liste der
// Nachweise (`pruefung`) nur ab EDITOR in der Web-Sitzung; über API-Keys gibt es davon nur, DASS etwas eingegangen ist.
// Namen und Freitexte können von Dritten stammen (Links): Sie stehen nie im AuditLog, in Aufgaben-Titeln oder Mitteilungen. So bleibt
// nach dem Löschen auch dort nichts zurück.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { fristenNach, istBeendet, loeschVormerkung, phaseErlaubt } from "@/lib/interessenten/regeln";
import { istZielStand, standErreicht } from "@/lib/interessenten/standwechsel";
import { baueVorschlaege } from "@/lib/interessenten/vorschlaege";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, darfAmOrt, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { fuehreAufgabenHinweisNachInTx } from "@/server/erinnerungen/aufgabe-status";
import { sichereNeuvermietungInTx } from "@/server/neuvermietung/angebot";
import { alsStand, amtAngegeben, geltendeEingaben, kennzeichen, ladeLinks, ladeStammdaten } from "@/server/interessenten/laden";
import { eigeneFelder, speicherePersonen } from "@/server/interessenten/speichern";
import { legeAufgabeAnInTx } from "./aufgaben";
import { aufgabeSchema } from "./aufgaben-schemata";
import { seitenLage } from "./blatt";
import { ortExistiert, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { interessentenBedingung, OFFENER_INTERESSENT, type InteressentenFilter } from "./interessenten-filter";
import { anlageStandSchema, interessentSchema, standSchema } from "./interessenten-schemata";

export const UNBEKANNT_INTERESSENT = "Diesen Interessenten gibt es nicht.";
export const PRO_SEITE = 50;
export const BESICHTIGUNG_TITEL = "Besichtigung mit einem Interessenten";
export const MELDUNG_NEUVERMIETUNG_ZU = "Die Neuvermietung zu diesem Interessenten ist abgeschlossen. Hier lässt sich nur noch absagen oder zurückziehen. Für eine neue Runde bitte an der Einheit eine neue Neuvermietung beginnen und die Person dort anlegen.";
export const MELDUNG_VERTRAG_WEB = "„Vertrag geschlossen“ setzt nur ein Mensch in der Web-Oberfläche, am besten über „Als Mieter übernehmen“.";

/** Was Liste und Schnittstellen sehen: ohne Bankverbindung, Geburtsdatum und Eingaben der Links. */
const ZEILE = {
  id: true,
  version: true,
  erstelltAm: true,
  geaendertAm: true,
  wohnungId: true,
  stand: true,
  standSeit: true,
  notiz: true,
  besichtigungAm: true,
  besichtigungUm: true,
  wunschtermine: true,
  erwachsene: true,
  kinder: true,
  angabenNeuAm: true,
  geprueftAm: true,
  loeschenAb: true,
  pruefdatenLoeschenAb: true,
  pruefdatenGeloeschtAm: true,
  mietverhaeltnisId: true,
  offenerLinkId: true,
  neuvermietungId: true,
  wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  personen: { select: { vorname: true, name: true, telefon: true, email: true, anschrift: true }, orderBy: { reihenfolge: "asc" } },
} satisfies Prisma.InteressentSelect;

type Zeile = Prisma.InteressentGetPayload<{ select: typeof ZEILE }>;
const mitGerechnetem = <T extends Zeile>(x: T) => ({
  ...x,
  /** neue Eingaben, die noch niemand geprüft hat */
  neueAngaben: x.angabenNeuAm !== null && (x.geprueftAm === null || x.geprueftAm.getTime() < x.angabenNeuAm.getTime()),
  loeschen: loeschVormerkung(x),
});

const REIHENFOLGE: Prisma.InteressentOrderByWithRelationInput[] = [{ standSeit: "desc" }, { erstelltAm: "desc" }, { id: "asc" }];

/** Interessenten nach Filter, seitenweise; ohne Ort nur an Einheiten im Bestand. */
export async function listeInteressenten(akteur: Akteur, f: InteressentenFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await verlangeFinanzOrt(akteur, f.ort, "lesen");
  const where = undBereich<Prisma.InteressentWhereInput>({ AND: [interessentenBedingung(f), f.ort ? {} : BESTAND_AN_WOHNUNG] }, anWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.interessent.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const eintraege = await db.interessent.findMany({ where, select: ZEILE, orderBy: REIHENFOLGE, skip: ab, take: proSeite });
  return { eintraege: eintraege.map(mitGerechnetem), gesamt, seite, seiten, ab, proSeite };
}
export type InteressentZeile = Awaited<ReturnType<typeof listeInteressenten>>["eintraege"][number];

/** Darf die Person Eingaben, Bankverbindung und Nachweise sehen? */
export async function darfPruefung(akteur: Akteur, wohnungId: string): Promise<boolean> {
  return akteur.art === "sitzung" && darfSchreiben(akteur) && (await darfAmOrt(akteur, { wohnungId }, "aendern"));
}

/** Ein Interessent mit Verlauf; `pruefung` nur mit Recht (siehe Dateikopf), sonst null. */
export async function holeInteressent(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const x = await db.interessent.findUnique({ where: { id }, select: ZEILE });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "lesen", UNBEKANNT_INTERESSENT);
  const [verlaufRoh, links, unterlagen, aufgaben] = await Promise.all([
    db.interessentVerlauf.findMany({ where: { interessentId: id }, select: { id: true, vonStand: true, nachStand: true, notiz: true, nutzerId: true, ueberKey: true, erstelltAm: true }, orderBy: [{ erstelltAm: "desc" }, { id: "desc" }] }),
    ladeLinks(db, id, x.stand),
    db.interessentUnterlage.findMany({ where: { interessentId: id }, select: { id: true, art: true, mimeTyp: true, groesse: true, erstelltAm: true, linkId: true, imEingang: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] }),
    db.aufgabe.findMany({ where: { interessentId: id }, select: { id: true, titel: true, status: true, faelligAm: true }, orderBy: [{ faelligAm: "asc" }, { id: "asc" }] }),
  ]);
  const namen = new Map((await db.user.findMany({ where: { id: { in: verlaufRoh.flatMap((v) => (v.nutzerId ? [v.nutzerId] : [])) } }, select: { id: true, name: true, email: true } })).map((n) => [n.id, n.name || n.email]));
  const eingaben = geltendeEingaben(links);
  let pruefung = null;
  if (await darfPruefung(akteur, x.wohnungId)) {
    const { amtZahlt, schreiben } = await db.interessent.findUniqueOrThrow({
      where: { id },
      select: { amtZahlt: true, schreiben: { select: { id: true, art: true, gueltigBis: true, erstelltAm: true, mitUnterschriftsbild: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] } },
    });
    const angegeben = amtAngegeben(eingaben);
    const stamm = await ladeStammdaten(db, id);
    pruefung = {
      stamm,
      links,
      eingaben,
      /** `vonVerwaltung`: hier hochgeladen, nicht über den Link (interessenten-nachweise.ts) */
      unterlagen: unterlagen.map(({ linkId, ...u }) => ({ ...u, vonVerwaltung: linkId === null })),
      /** Mietangebot und Vertragsentwurf (interessenten-schreiben.ts) */
      schreiben,
      /** Eine öffentliche Stelle zahlt die Miete: von der Verwaltung gesetzt oder in der Selbstauskunft angegeben */
      amt: { gesetzt: amtZahlt, angegeben, zahlt: amtZahlt || angegeben },
      vorschlaege: baueVorschlaege(alsStand(stamm), eingaben.map((l) => l.angaben!)),
      kennzeichen: kennzeichen(x.version, eingaben),
    };
  }
  return {
    ...mitGerechnetem(x),
    verlauf: verlaufRoh.map(({ nutzerId, ...v }) => ({ ...v, wer: (nutzerId && namen.get(nutzerId)) || null })),
    /** nur was es gibt, ohne Inhalt */
    eingaenge: links.filter((l) => l.angabenAm).map((l) => ({ phase: l.phase, eingegangenAm: l.angabenAm! })),
    unterlagenArten: unterlagen.map((u) => ({ art: u.art, eingegangenAm: u.erstelltAm })),
    aufgaben,
    pruefung,
  };
}
export type InteressentAnsicht = Awaited<ReturnType<typeof holeInteressent>>;

/** Lädt den Interessenten in der Transaktion und verlangt das Recht zum Ändern an seiner Einheit. */
export async function verlangeInteressent(tx: Tx, akteur: Akteur, id: string) {
  const x = await tx.interessent.findUnique({ where: { id }, select: { id: true, version: true, wohnungId: true, neuvermietungId: true, neuvermietung: { select: { abgeschlossenAm: true } }, stand: true, standSeit: true, besichtigungAm: true, besichtigungUm: true, mietverhaeltnisId: true, loeschenAb: true, pruefdatenLoeschenAb: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  return x;
}

/**
 * Legt einen Interessenten an einer Einheit an (nur Web-Oberfläche), auf Wunsch gleich mit Stand und Termin. Er gehört zur offenen
 * Neuvermietung; gibt es keine, beginnt sie im selben Schritt.
 */
export async function legeInteressentAn(akteur: Akteur, wohnungId: string, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const d = pruefe(interessentSchema, eingabe);
  const s = pruefe(anlageStandSchema, eingabe);
  const termin = s.stand === "BESICHTIGUNG_GEPLANT" ? { besichtigungAm: s.besichtigungAm, besichtigungUm: s.besichtigungUm } : {};
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  return db.$transaction(async (tx) => {
    if (!(await ortExistiert(tx, "wohnung", wohnungId))) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
    const nv = await sichereNeuvermietungInTx(tx, akteur, wohnungId);
    await tx.neuvermietung.update({ where: { id: nv.id }, data: { anfragen: { increment: 1 } } });
    const x = await tx.interessent.create({ data: { ...eigeneFelder(d), ...termin, wohnungId, neuvermietungId: nv.id, stand: s.stand, standSeit: heuteBerechnen() }, select: { id: true } });
    await speicherePersonen(tx, x.id, d.personen);
    await tx.interessentVerlauf.create({ data: { interessentId: x.id, nachStand: s.stand, nutzerId: akteur.nutzer.id } });
    await auditEintrag(tx, akteur, "anlegen", "Interessent", x.id, { wohnungId, neuvermietungId: nv.id, stand: s.stand });
    if (s.stand === "BESICHTIGUNG_GEPLANT" && s.besichtigungAm) await fuehreTerminNach(tx, akteur, { id: x.id, wohnungId }, s.besichtigungAm, s.besichtigungUm);
    return x;
  });
}

/** Ersetzt die Stammdaten (Personen, Personenzahl, Notiz, Bankverbindung, Notfallkontakt); nur Web-Oberfläche. */
export async function aendereInteressent(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(interessentSchema, eingabe);
  await db.$transaction(async (tx) => {
    await verlangeInteressent(tx, akteur, id);
    const { count } = await tx.interessent.updateMany({ where: { id, version }, data: { ...eigeneFelder(d), version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.interessent.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_INTERESSENT);
    await speicherePersonen(tx, id, d.personen);
    await auditEintrag(tx, akteur, "aendern", "Interessent", id, { personen: d.personen.length });
  });
}

/** Termin als verknüpfte Aufgabe: offene wird verschoben, sonst entsteht eine. Der Titel nennt niemanden. */
async function fuehreTerminNach(tx: Tx, akteur: Akteur, x: { id: string; wohnungId: string }, am: Date, um: string | null) {
  const beschreibung = `Termin am Interessenten eingetragen${um ? `, ${um} Uhr` : ""}. Einzelheiten unter „Interessenten“.`;
  const offen = await tx.aufgabe.findFirst({ where: { interessentId: x.id, status: { not: "ERLEDIGT" } }, select: { id: true }, orderBy: { erstelltAm: "desc" } });
  if (offen) {
    await tx.aufgabe.update({ where: { id: offen.id }, data: { faelligAm: am, beschreibung, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Aufgabe", offen.id, { felder: ["faelligAm"], interessentId: x.id });
    return;
  }
  const daten = pruefe(aufgabeSchema, { titel: BESICHTIGUNG_TITEL, beschreibung, kategorie: "Vermietung", faelligAm: datumZuEingabe(am) });
  await legeAufgabeAnInTx(tx, akteur, { art: "wohnung", id: x.wohnungId }, daten, { interessentId: x.id });
}

/**
 * Wechselt den Stand in der Transaktion des Aufrufers: Verlauf, Fristen zum Löschen, erledigte Terminaufgaben und Links, die zum neuen
 * Stand nicht mehr passen, werden widerrufen.
 */
export async function wechsleStandInTx(tx: Tx, akteur: Akteur, x: { id: string; stand: InteressentStand }, neu: InteressentStand, o: { notiz?: string | null; daten?: Prisma.InteressentUncheckedUpdateInput } = {}) {
  const heute = heuteBerechnen();
  await tx.interessent.update({ where: { id: x.id }, data: { stand: neu, standSeit: heute, ...fristenNach(neu, heute), ...o.daten, version: { increment: 1 } } });
  await tx.interessentVerlauf.create({ data: { interessentId: x.id, vonStand: x.stand, nachStand: neu, notiz: o.notiz ?? null, nutzerId: akteur.nutzer.id, ueberKey: akteur.art === "key" } });
  const phasen = (["BESICHTIGUNG", "ANMIETUNG", "ENTSCHEIDUNG"] as const).filter((p) => !phaseErlaubt(p, neu));
  if (phasen.length) await tx.interessentLink.updateMany({ where: { interessentId: x.id, widerrufenAm: null, phase: { in: phasen } }, data: { widerrufenAm: new Date() } });
  if (neu !== "ANFRAGE" && neu !== "BESICHTIGUNG_GEPLANT") {
    const offen = { interessentId: x.id, status: { not: "ERLEDIGT" } } satisfies Prisma.AufgabeWhereInput;
    const termine = await tx.aufgabe.findMany({ where: offen, select: { id: true, status: true, faelligAm: true } });
    await tx.aufgabe.updateMany({ where: { ...offen, id: { in: termine.map((a) => a.id) } }, data: { status: "ERLEDIGT", erledigtAm: heute, version: { increment: 1 } } });
    for (const a of termine) await fuehreAufgabenHinweisNachInTx(tx, a, { status: "ERLEDIGT", faelligAm: a.faelligAm });
  }
  await auditEintrag(tx, akteur, "status", "Interessent", x.id, { von: x.stand, nach: neu });
}

/** Stand wechseln, Termin setzen, Notiz in den Verlauf schreiben bzw. die interne Notiz ersetzen (auch per Key). */
export async function setzeInteressentStand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, interneNotiz?: string | null): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(standSchema, eingabe);
  if (!d.stand && !d.verlaufNotiz && interneNotiz === undefined) throw new EingabeFehler({ verlaufNotiz: "Bitte einen neuen Stand wählen oder etwas eintragen." });
  if (d.stand === "VERTRAG" && akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_VERTRAG_WEB);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;
    const x = await verlangeInteressent(tx, akteur, id);
    if (x.version !== version) throw new KonfliktFehler();
    const neu = d.stand ?? x.stand;
    // Paket „neuvermietung“: Nach dem Abschluss geht es nur noch zum Ende hin.
    if (d.stand && !istBeendet(d.stand) && x.neuvermietung?.abgeschlossenAm) throw new RegelFehler(MELDUNG_NEUVERMIETUNG_ZU);
    const termin = neu === "BESICHTIGUNG_GEPLANT" && d.stand ? { besichtigungAm: d.besichtigungAm, besichtigungUm: d.besichtigungUm } : {};
    const daten = { ...termin, ...(interneNotiz !== undefined ? { notiz: interneNotiz } : {}) };
    if (neu !== x.stand) await wechsleStandInTx(tx, akteur, x, neu, { notiz: d.verlaufNotiz, daten });
    else {
      await tx.interessent.update({ where: { id }, data: { ...daten, version: { increment: 1 } } });
      if (d.verlaufNotiz) await tx.interessentVerlauf.create({ data: { interessentId: id, notiz: d.verlaufNotiz, nutzerId: akteur.nutzer.id, ueberKey: akteur.art === "key" } });
      await auditEintrag(tx, akteur, "aendern", "Interessent", id, { felder: [...(d.verlaufNotiz ? ["verlauf"] : []), ...(interneNotiz !== undefined ? ["notiz"] : []), ...Object.keys(termin)] });
    }
    if (d.stand === "BESICHTIGUNG_GEPLANT" && d.besichtigungAm) await fuehreTerminNach(tx, akteur, x, d.besichtigungAm, d.besichtigungUm);
  });
}

/**
 * Standwechsel, den eine andere Aktion braucht (Paket „gefuehrt“): derselbe Dienst wie „Stand und Notiz“, nur in der Web-Oberfläche und nur nach
 * vorn. Ist der Stand schon erreicht, geschieht nichts. `version` ist die Version für die Aktion danach.
 */
export async function hebeStandAn(akteur: Akteur, id: string, baseVersion: unknown, ziel: unknown): Promise<{ version: number; gewechselt: boolean }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  if (!istZielStand(ziel)) throw new EingabeFehler({}, "Auf diesen Stand lässt sich hier nicht wechseln.");
  const x = await db.$transaction((tx) => verlangeInteressent(tx, akteur, id));
  if (istBeendet(x.stand)) throw new RegelFehler("Der Vorgang ist beendet. Den Stand ändern Sie unter „Stand und Notiz“.");
  if (standErreicht(x.stand, ziel)) return { version, gewechselt: false };
  // Prüft Version, Rechte und den Abschluss der Neuvermietung unter der Sperre und schreibt Verlauf und AuditLog.
  await setzeInteressentStand(akteur, id, version, { stand: ziel });
  return { version: version + 1, gewechselt: true };
}

/** Sagt alle übrigen offenen Interessenten derselben Neuvermietung ab (nach dem Vertragsschluss; nur Web-Oberfläche). */
export async function sageUebrigenAb(akteur: Akteur, id: string): Promise<{ abgesagt: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  return db.$transaction(async (tx) => {
    const x = await verlangeInteressent(tx, akteur, id);
    if (x.stand !== "VERTRAG") throw new RegelFehler("Die übrigen Interessenten lassen sich erst gesammelt absagen, wenn der Vertrag geschlossen ist.");
    const andere = await tx.interessent.findMany({ where: { wohnungId: x.wohnungId, neuvermietungId: x.neuvermietungId, id: { not: id }, ...OFFENER_INTERESSENT }, select: { id: true, stand: true }, orderBy: { id: "asc" } });
    for (const a of andere) await wechsleStandInTx(tx, akteur, a, "ABGESAGT");
    return { abgesagt: andere.length };
  });
}

/** Zahl der übrigen offenen Interessenten derselben Neuvermietung. */
export async function zaehleUebrige(akteur: Akteur, id: string): Promise<number> {
  verlangeLesen(akteur);
  const x = await db.interessent.findUnique({ where: { id }, select: { wohnungId: true, neuvermietungId: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "lesen", UNBEKANNT_INTERESSENT);
  return db.interessent.count({ where: { wohnungId: x.wohnungId, neuvermietungId: x.neuvermietungId, id: { not: id }, ...OFFENER_INTERESSENT } });
}
