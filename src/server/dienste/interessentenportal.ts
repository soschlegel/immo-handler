// Öffentlicher Weg der Interessenten (Paket „interessenten“): Angaben über einen Einladungslink ansehen, speichern und Nachweise
// hochladen – ohne Konto und ohne Akteur. Der einzige Weg, auf dem Unbekannte Fachdaten schreiben; deshalb stehen hier alle Prüfungen:
//
// - Einziger Ausweis ist das Token (256 Bit, gespeichert nur als Hash). Einheit, Interessent und Phase kommen aus dem Link, nie aus der
//   Eingabe; unbekannte Felder verwirft das Schema der Phase, nicht gestellte Fragen werden nicht gespeichert.
// - Ungültig (unbekannt, abgelaufen, widerrufen, durch neuen ersetzt, Phase passt nicht mehr zum Stand, Vermieterangaben fehlen) ergibt
//   immer dasselbe: null bzw. `LINK_UNGUELTIG`, ohne Hinweis auf den Grund.
// - Gelesen wird mit fester Feldauswahl: Vermieter, freigegebene Angaben zur Einheit, die eigenen Eingaben DIESES Links. Nie andere
//   Interessenten, Notizen, Stand, Stammdaten oder andere Phasen. Der offene Link zeigt nie frühere Absendungen.
// - Reihenfolge: Absender (im Speicher), Token, Speicherungen des Links, dann erst Schema und teure Arbeit; in der Transaktion unter der
//   Sperre des Links gelten Gültigkeit und Begrenzung noch einmal.
// - Eingaben sind Vorschläge: Stammdaten ändert nur die Verwaltung. Nur beim offenen Link entsteht ein neuer Interessent „Anfrage“.
// - Nachweise liegen in `InteressentUnterlage`, nicht unter Dokumente: keine Texterkennung, keine KI, keine Suche, kein REST/MCP.
//
// Nutzt sharp (über interessenten/unterlagen.ts): nicht aus Dateien importieren, die der Worker lädt.

import type { Prisma } from "@/generated/prisma/client";
import { heute, TAG_MS } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { leseAngaben, type Angaben } from "@/lib/interessenten/angaben";
import { LINK_TAGE_MAX, MAX_OFFEN_GESAMT, MAX_OFFEN_JE_TAG, MAX_SPEICHERN_JE_STUNDE, MAX_SPEICHERN_JE_TAG, MAX_UNTERLAGEN, UNTERLAGE_ARTEN, type InteressentPhase, type UnterlageArt } from "@/lib/interessenten/arten";
import { leseEinstellungen, type LinkEinstellungen } from "@/lib/interessenten/link";
import { phaseErlaubt } from "@/lib/interessenten/regeln";
import { einheitText } from "@/lib/nutzung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { oeffentlicherEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { hashLinkToken, siehtAusWieLinkToken } from "@/server/interessenten/token";
import { bereiteUnterlageAuf, pruefeUnterlageAuswahl, unterlageName } from "@/server/interessenten/unterlagen";
import { gezaehlteLinks } from "@/server/interessenten/zaehlung";
import { verantwortliche, vermieterVollstaendig } from "@/server/interessenten/vermieter";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { legeDateiAb } from "@/server/speicher";
import { raeumeDateiAuf, sperreDatei } from "./dokument-ablage";
import { pruefe } from "./gemeinsam";
import { anmietungSchema, besichtigungSchema, entscheidungSchema } from "./interessenten-schemata";

export const LINK_UNGUELTIG = "Dieser Link ist nicht mehr gültig.";
export const MELDUNG_ZU_VIELE_ABSENDER = "Zu viele Aufrufe in kurzer Zeit. Bitte in einer Viertelstunde erneut versuchen.";
export const MELDUNG_ZU_VIELE_SPEICHERN = "Über diesen Link wurde in kurzer Zeit sehr oft gespeichert. Bitte später erneut versuchen.";
export const MELDUNG_OFFEN_VOLL = "Über diesen Link sind schon sehr viele Anfragen eingegangen. Bitte wenden Sie sich direkt an den Vermieter.";

/** Wirft statt „ungültig“ zurückzugeben (Schreibwege); die Meldung nennt nie den Grund. */
export class LinkUngueltigFehler extends RegelFehler {
  constructor() {
    super(LINK_UNGUELTIG);
  }
}

function begrenzeAbsender(absender: string): void {
  const r = anmeldeBegrenzung.interessentenJeAbsender.pruefe(absender);
  if (!r.erlaubt) throw new ZuVieleAnfragenFehler(r.wartenSekunden, MELDUNG_ZU_VIELE_ABSENDER);
}

interface GueltigerLink {
  id: string;
  wohnungId: string;
  interessentId: string | null;
  phase: InteressentPhase;
  einstellungen: LinkEinstellungen;
  laeuftAbAm: Date;
  angaben: Prisma.JsonValue;
  angabenAm: Date | null;
}

/** Der Link zum Token, wenn er jetzt gilt; sonst null (siehe Dateikopf). */
async function ladeGueltigen(client: Tx | typeof db, token: unknown): Promise<GueltigerLink | null> {
  if (!siehtAusWieLinkToken(token)) return null;
  const l = await client.interessentLink.findUnique({
    where: { tokenHash: hashLinkToken(token) },
    select: { id: true, wohnungId: true, interessentId: true, phase: true, einstellungen: true, laeuftAbAm: true, widerrufenAm: true, angaben: true, angabenAm: true, interessent: { select: { stand: true } } },
  });
  if (!l) return null;
  if (l.widerrufenAm !== null || l.laeuftAbAm.getTime() <= Date.now()) return null;
  if (l.interessentId ? !l.interessent || !phaseErlaubt(l.phase, l.interessent.stand) : l.phase !== "BESICHTIGUNG") return null;
  return { id: l.id, wohnungId: l.wohnungId, interessentId: l.interessentId, phase: l.phase, einstellungen: leseEinstellungen(l.einstellungen), laeuftAbAm: l.laeuftAbAm, angaben: l.angaben, angabenAm: l.angabenAm };
}

/** Welche Nachweise der Link annimmt (Art. 5 Abs. 1 Buchst. c DSGVO: zahlt eine öffentliche Stelle, nur deren Nachweis). */
function erlaubteUnterlagen(l: Pick<GueltigerLink, "phase" | "einstellungen">): UnterlageArt[] {
  if (l.phase !== "ENTSCHEIDUNG") return [];
  return l.einstellungen.oeffentlicheStelle ? ["KOSTENUEBERNAHME"] : ["EINKOMMEN", "BONITAET"];
}

/** Freigegebene Angaben zur Einheit, je Zeile ein Text. */
async function einheitZeilen(l: GueltigerLink): Promise<string[]> {
  const e = l.einstellungen;
  const w = await db.wohnung.findUniqueOrThrow({
    where: { id: l.wohnungId },
    select: { art: true, zimmer: true, wohnflaecheQm: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } },
  });
  const a = mietsacheAnschrift(w, w.wohnobjekt);
  const dezimal = (x: { toString(): string }) => x.toString().replace(".", ",");
  const groesse = [e.zimmer && w.zimmer && `${dezimal(w.zimmer)} Zimmer`, e.flaeche && w.wohnflaecheQm && `${dezimal(w.wohnflaecheQm)} m²`].filter(Boolean).join(", ");
  const miete = [e.kaltmieteCent !== null && `Kaltmiete ${euroText(e.kaltmieteCent)}`, e.nebenkostenCent !== null && `Nebenkosten ${euroText(e.nebenkostenCent)}`].filter(Boolean).join(", ");
  return [e.anschrift ? `${einheitText(w.art)} ${a.strasse}, ${a.plz} ${a.ort}` : `${einheitText(w.art)} in ${w.wohnobjekt.ort}`, groesse, miete].filter(Boolean);
}

export interface LinkAnsicht {
  phase: InteressentPhase;
  /** ohne Bezug zu einer Person (Aushang, Anzeige) */
  offen: boolean;
  verantwortliche: { name: string; anschrift: string; kontakt: string | null }[];
  einheit: string[];
  fragen: { haustiere: boolean; einkommenArt: "BETRAG" | "SCHWELLE"; schwelleCent: number | null };
  gueltigBis: Date;
  /** eigene bisherige Angaben dieses Links; beim offenen Link immer null */
  angaben: Angaben | null;
  angabenAm: Date | null;
  unterlagenArten: UnterlageArt[];
  unterlagen: { id: string; art: UnterlageArt; mimeTyp: string; erstelltAm: Date }[];
}

/** Was die Seite zeigt; null bei jedem ungültigen Link. */
export async function oeffneLink(token: unknown, absender: string): Promise<LinkAnsicht | null> {
  begrenzeAbsender(absender);
  const l = await ladeGueltigen(db, token);
  if (!l) return null;
  const vermieter = await vermieterDerEinheit(db, l.wohnungId);
  if (!vermieterVollstaendig(vermieter)) return null;
  const offen = l.interessentId === null;
  const unterlagen = offen ? [] : await db.interessentUnterlage.findMany({ where: { linkId: l.id }, select: { id: true, art: true, mimeTyp: true, erstelltAm: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });
  return {
    phase: l.phase,
    offen,
    verantwortliche: verantwortliche(vermieter),
    einheit: await einheitZeilen(l),
    fragen: { haustiere: l.einstellungen.haustiereFragen, einkommenArt: l.einstellungen.einkommenArt, schwelleCent: l.einstellungen.schwelleCent },
    gueltigBis: l.laeuftAbAm,
    angaben: offen ? null : leseAngaben(l.phase, l.angaben),
    angabenAm: offen ? null : l.angabenAm,
    unterlagenArten: erlaubteUnterlagen(l),
    unterlagen,
  };
}

/**
 * Speicherungen zählen: je Interessent und Phase (Stunde und Tag), beim offenen Link je Einheit (Tag und gesamt). Frühere Links zählen
 * mit, damit ein neuer Link die Grenze nicht zurücksetzt. „Gesamt“ meint die letzten 30 Tage, so lange gilt ein Link höchstens – sonst
 * wäre eine Einheit nach 100 Anfragen für immer gesperrt.
 */
async function begrenzeLink(client: Tx | typeof db, l: Pick<GueltigerLink, "interessentId" | "wohnungId" | "phase">): Promise<void> {
  const zaehle = (seitMs: number) => client.interessentEingang.count({ where: { link: gezaehlteLinks(l), erstelltAm: { gt: new Date(Date.now() - seitMs) } } });
  if (l.interessentId === null) {
    if ((await zaehle(LINK_TAGE_MAX * TAG_MS)) >= MAX_OFFEN_GESAMT || (await zaehle(TAG_MS)) >= MAX_OFFEN_JE_TAG) throw new ZuVieleAnfragenFehler(TAG_MS / 1000, MELDUNG_OFFEN_VOLL);
    return;
  }
  if ((await zaehle(TAG_MS)) >= MAX_SPEICHERN_JE_TAG) throw new ZuVieleAnfragenFehler(TAG_MS / 1000, MELDUNG_ZU_VIELE_SPEICHERN);
  if ((await zaehle(TAG_MS / 24)) >= MAX_SPEICHERN_JE_STUNDE) throw new ZuVieleAnfragenFehler(3600, MELDUNG_ZU_VIELE_SPEICHERN);
}

/** Gültigkeit und Begrenzung unter der Sperre des Links noch einmal prüfen und die Speicherung zählen. */
async function inTx(tx: Tx, token: unknown, vorher: GueltigerLink): Promise<GueltigerLink> {
  const linkId = vorher.id;
  // Erst der Interessent, dann der Link: dieselbe Reihenfolge wie Standwechsel, neuer Link und Löschen.
  if (vorher.interessentId) await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${vorher.interessentId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "InteressentLink" WHERE id = ${linkId} FOR UPDATE`;
  const l = await ladeGueltigen(tx, token);
  if (!l || l.id !== linkId) throw new LinkUngueltigFehler();
  await begrenzeLink(tx, l);
  await tx.interessentEingang.create({ data: { linkId } });
  return l;
}

/** Prüfungen vor jeder Speicherung: Absender, Link, Vermieterangaben, Begrenzung. */
async function vorab(token: unknown, absender: string): Promise<GueltigerLink> {
  begrenzeAbsender(absender);
  const l = await ladeGueltigen(db, token);
  if (!l || !vermieterVollstaendig(await vermieterDerEinheit(db, l.wohnungId))) throw new LinkUngueltigFehler();
  await begrenzeLink(db, l);
  return l;
}

const leseEingabe = (l: GueltigerLink, eingabe: unknown) =>
  l.phase === "BESICHTIGUNG" ? pruefe(besichtigungSchema, eingabe) : l.phase === "ANMIETUNG" ? pruefe(anmietungSchema(l.einstellungen), eingabe) : pruefe(entscheidungSchema, eingabe);

/** Speichert die Angaben zu einem Link: ersetzt die letzte Fassung bzw. legt beim offenen Link einen neuen Interessenten an. */
export async function speichereAngaben(token: unknown, absender: string, eingabe: unknown): Promise<void> {
  const vorher = await vorab(token, absender);
  const daten = leseEingabe(vorher, eingabe);
  await db.$transaction(async (tx) => {
    const l = await inTx(tx, token, vorher);
    const jetzt = new Date();
    if (l.interessentId === null) {
      const d = pruefe(besichtigungSchema, eingabe);
      const x = await tx.interessent.create({
        data: { wohnungId: l.wohnungId, standSeit: heute(), offenerLinkId: l.id, wunschtermine: d.wunschtermine, angabenNeuAm: jetzt, personen: { create: { reihenfolge: 0, vorname: d.vorname, name: d.name, anschrift: d.anschrift, telefon: d.telefon, email: d.email } } },
        select: { id: true },
      });
      await tx.interessentVerlauf.create({ data: { interessentId: x.id, nachStand: "ANFRAGE" } });
      await oeffentlicherEintrag(tx, "anlegen", "Interessent", x.id, { wohnungId: l.wohnungId, linkId: l.id });
      return;
    }
    await tx.interessentLink.update({ where: { id: l.id }, data: { angaben: daten as unknown as Prisma.InputJsonValue, angabenAm: jetzt, angabenFassung: { increment: 1 } } });
    await tx.interessent.update({ where: { id: l.interessentId }, data: { angabenNeuAm: jetzt } });
    await oeffentlicherEintrag(tx, "angaben-eingegangen", "Interessent", l.interessentId, { phase: l.phase, linkId: l.id });
  });
}

/** Nimmt einen Nachweis an (nur Link nach der Entscheidung). */
export async function ladeNachweisHoch(token: unknown, absender: string, art: unknown, quellen: readonly DateiQuelle[]): Promise<void> {
  const vorher = await vorab(token, absender);
  if (!vorher.interessentId || !(UNTERLAGE_ARTEN as readonly unknown[]).includes(art) || !erlaubteUnterlagen(vorher).includes(art as UnterlageArt)) {
    throw new EingabeFehler({ datei: "Diese Unterlage wird über diesen Link nicht angenommen." }, "Diese Unterlage wird über diesen Link nicht angenommen.");
  }
  const gewaehlt = art as UnterlageArt;
  const quelle = pruefeUnterlageAuswahl(quellen);
  const pruefeAnzahl = async (client: Tx | typeof db) => {
    if ((await client.interessentUnterlage.count({ where: { linkId: vorher.id } })) >= MAX_UNTERLAGEN) throw new RegelFehler(`Es sind schon ${MAX_UNTERLAGEN} Dateien hochgeladen. Bitte zuerst eine entfernen.`, "datei");
  };
  await pruefeAnzahl(db);
  const fertig = await bereiteUnterlageAuf(quelle);
  try {
    await db.$transaction(
      async (tx) => {
        const l = await inTx(tx, token, vorher);
        await pruefeAnzahl(tx);
        const interessentId = l.interessentId!;
        await sperreDatei(tx, fertig.hash);
        await legeDateiAb(fertig.inhalt);
        const nr = (await tx.interessentUnterlage.count({ where: { interessentId, art: gewaehlt } })) + 1;
        await tx.interessentUnterlage.create({ data: { interessentId, linkId: l.id, art: gewaehlt, dateiname: unterlageName(gewaehlt, nr, fertig.mimeTyp), mimeTyp: fertig.mimeTyp, groesse: fertig.inhalt.length, sha256: fertig.hash } });
        await tx.interessent.update({ where: { id: interessentId }, data: { angabenNeuAm: new Date() } });
        await oeffentlicherEintrag(tx, "nachweis-eingegangen", "Interessent", interessentId, { art: gewaehlt, linkId: l.id });
      },
      { timeout: 20_000 },
    );
  } catch (fehler) {
    await raeumeDateiAuf(fertig.hash);
    throw fehler;
  }
}

/** Entfernt einen über DIESEN Link hochgeladenen Nachweis samt Datei. */
export async function entferneNachweis(token: unknown, absender: string, unterlageId: unknown): Promise<void> {
  const vorher = await vorab(token, absender);
  const id = typeof unterlageId === "string" ? unterlageId : "";
  const hash = await db.$transaction(async (tx) => {
    const l = await inTx(tx, token, vorher);
    const u = l.interessentId ? await tx.interessentUnterlage.findFirst({ where: { id, linkId: l.id }, select: { id: true, sha256: true } }) : null;
    if (!u) throw new RegelFehler("Diese Datei gibt es nicht mehr.");
    await tx.interessentUnterlage.delete({ where: { id: u.id } });
    await oeffentlicherEintrag(tx, "nachweis-entfernt", "Interessent", l.interessentId!, { linkId: l.id });
    return u.sha256;
  });
  await raeumeDateiAuf(hash);
}
