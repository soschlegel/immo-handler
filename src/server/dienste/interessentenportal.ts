// Öffentlicher Weg der Interessenten (Paket „interessenten“): Angaben über einen Einladungslink ansehen, speichern und Nachweise
// hochladen – ohne Konto und ohne Akteur. Der einzige Weg, auf dem Unbekannte Fachdaten schreiben; deshalb stehen hier alle Prüfungen:
//
// - Einziger Ausweis ist das Token (256 Bit, gespeichert nur als Hash). Einheit, Interessent und Phase kommen aus dem Link, nie aus der
//   Eingabe; unbekannte Felder verwirft das Schema der Phase, nicht gestellte Fragen werden nicht gespeichert.
// - Ungültig (unbekannt, abgelaufen, widerrufen, durch neuen ersetzt, Phase passt nicht mehr zum Stand, Vermieterangaben fehlen) ergibt
//   immer dasselbe: null bzw. `LINK_UNGUELTIG`, ohne Hinweis auf den Grund.
// - Links mit PIN: Ohne gültige Freigabe (`pin.ts`, Cookie) endet jeder Weg in `verlangeFreigabe`, vor jedem Lesen und unter der Sperre noch
//   einmal. Bis dahin sagt die App nur „PIN nötig“ bzw. „gesperrt“. Das unterscheidet sich von „ungültig“, verrät aber nichts: Wer es sieht,
//   hat schon das Token aus 256 Bit Zufall; ein geratenes oder unbekanntes Token bleibt „ungültig“.
// - Falsche PINs zählen am Link unter Zeilensperre, bevor gerechnet wird: Auch gleichzeitig gibt es nie mehr als `MAX_PIN_VERSUCHE` Versuche.
// - Gelesen wird mit fester Feldauswahl: Vermieter, freigegebene Angaben zur Einheit, die eigenen Eingaben DIESES Links. Nie andere
//   Interessenten, Notizen, Stand, Stammdaten oder andere Phasen; ob eine öffentliche Stelle zahlen soll, zeigt sich nur an den Nachweisen, die er annimmt. Der offene Link zeigt nie frühere Absendungen.
// - Reihenfolge: Absender (im Speicher), Token, Speicherungen des Links, dann erst Schema und teure Arbeit; in der Transaktion unter der
//   Sperre des Links gelten Gültigkeit und Begrenzung noch einmal.
// - Eingaben sind Vorschläge: Stammdaten ändert nur die Verwaltung. Nur beim offenen Link entsteht ein neuer Interessent „Anfrage“.
// - Nachweise liegen in `InteressentUnterlage`, nicht unter Dokumente: keine Texterkennung, keine KI, keine Suche, kein REST/MCP.
//
// Nutzt sharp (über interessenten/ablage.ts): nicht aus Dateien importieren, die der Worker lädt.

import type { Prisma } from "@/generated/prisma/client";
import { heute, TAG_MS } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { leseAngaben, type Angaben } from "@/lib/interessenten/angaben";
import { LINK_TAGE_MAX, MAX_OFFEN_GESAMT, MAX_OFFEN_JE_TAG, MAX_PIN_VERSUCHE, MAX_SPEICHERN_JE_STUNDE, MAX_SPEICHERN_JE_TAG, PIN_STELLEN, UNTERLAGE_ARTEN, type InteressentPhase, type InteressentStand, type UnterlageArt } from "@/lib/interessenten/arten";
import { leseEinstellungen, type LinkEinstellungen } from "@/lib/interessenten/link";
import { phaseErlaubt } from "@/lib/interessenten/regeln";
import { mieterwegeHier } from "@/lib/mieter-image";
import { einheitText } from "@/lib/nutzung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { pruefePasswort } from "@/server/anmeldung/passwort";
import { oeffentlicherEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterOhneBank } from "@/server/eigentum/wirksam";
import { legeUnterlageAn } from "@/server/interessenten/ablage";
import { zahltAmt } from "@/server/interessenten/laden";
import { erstelleFreigabe, freigabeGilt, type Freigabe } from "@/server/interessenten/pin";
import { hashLinkToken, siehtAusWieLinkToken } from "@/server/interessenten/token";
import { sperreNeuvermietung } from "@/server/neuvermietung/angebot";
import { gezaehlteLinks } from "@/server/interessenten/zaehlung";
import { verantwortliche, vermieterVollstaendig } from "@/server/interessenten/vermieter";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { raeumeDateiAuf } from "./dokument-ablage";
import { pruefe } from "./gemeinsam";
import { anmietungSchema, besichtigungSchema, entscheidungSchema } from "./interessenten-schemata";

export const LINK_UNGUELTIG = "Dieser Link ist nicht mehr gültig.";
export const MELDUNG_ZU_VIELE_ABSENDER = "Zu viele Aufrufe in kurzer Zeit. Bitte in einer Viertelstunde erneut versuchen.";
export const MELDUNG_ZU_VIELE_SPEICHERN = "Über diesen Link wurde in kurzer Zeit sehr oft gespeichert. Bitte später erneut versuchen.";
export const MELDUNG_OFFEN_VOLL = "Über diesen Link sind schon sehr viele Anfragen eingegangen. Bitte wenden Sie sich direkt an den Vermieter.";

export const LINK_GESPERRT = "Dieser Link ist gesperrt. Bitte wenden Sie sich an den Vermieter.";
export const MELDUNG_PIN_NOETIG = "Die Freigabe mit der PIN ist abgelaufen. Öffnen Sie diesen Link in einem zweiten Fenster und geben Sie dort die PIN ein. Danach können Sie hier weitermachen, ohne etwas neu einzutippen.";
const OEFFNEN_ABSTAND_MS = 60_000;

/** Wirft statt „ungültig“ zurückzugeben (Schreibwege); die Meldung nennt nie den Grund. */
export class LinkUngueltigFehler extends RegelFehler {
  constructor() {
    super(LINK_UNGUELTIG);
  }
}

/** Der Link gilt, verlangt aber zuerst die PIN. Sagt sonst nichts über ihn. */
export class PinNoetigFehler extends RegelFehler {
  constructor() {
    super(MELDUNG_PIN_NOETIG);
  }
}
/** Zu viele falsche PINs; auch die richtige gilt dann nicht mehr. */
export class LinkGesperrtFehler extends RegelFehler {
  constructor() {
    super(LINK_GESPERRT);
  }
}

async function begrenzeAbsender(absender: string): Promise<void> {
  const r = await anmeldeBegrenzung.interessentenJeAbsender.pruefe(absender);
  if (!r.erlaubt) throw new ZuVieleAnfragenFehler(r.wartenSekunden, MELDUNG_ZU_VIELE_ABSENDER);
}

interface GueltigerLink {
  id: string;
  wohnungId: string;
  interessentId: string | null;
  neuvermietungId: string | null;
  phase: InteressentPhase;
  /** Stand des Interessenten; null beim offenen Link */
  stand: InteressentStand | null;
  einstellungen: LinkEinstellungen;
  laeuftAbAm: Date;
  angaben: Prisma.JsonValue;
  angabenAm: Date | null;
  pinHash: string | null;
  pinFehlversuche: number;
  pinGesperrtAm: Date | null;
  pinFassung: number;
}

/** Der Link zum Token, wenn er jetzt gilt; sonst null (siehe Dateikopf). */
async function ladeGueltigen(client: Tx | typeof db, token: unknown): Promise<GueltigerLink | null> {
  // Mit gesetzter Mieter-Adresse gelten die Links nur noch dort.
  if (!mieterwegeHier() || !siehtAusWieLinkToken(token)) return null;
  const l = await client.interessentLink.findUnique({
    where: { tokenHash: hashLinkToken(token) },
    select: { id: true, wohnungId: true, interessentId: true, neuvermietungId: true, phase: true, einstellungen: true, laeuftAbAm: true, widerrufenAm: true, angaben: true, angabenAm: true, pinHash: true, pinFehlversuche: true, pinGesperrtAm: true, pinFassung: true, interessent: { select: { stand: true } } },
  });
  if (!l) return null;
  if (l.widerrufenAm !== null || l.laeuftAbAm.getTime() <= Date.now()) return null;
  if (l.interessentId ? !l.interessent || !phaseErlaubt(l.phase, l.interessent.stand) : l.phase !== "BESICHTIGUNG") return null;
  return { ...l, stand: l.interessent?.stand ?? null, einstellungen: leseEinstellungen(l.einstellungen) };
}

/** Links mit PIN: nur mit gültiger Freigabe weiter; gesperrt geht vor. Links ohne PIN brauchen keine. */
function verlangeFreigabe(l: GueltigerLink, freigabe: unknown): void {
  if (l.pinHash === null) return;
  if (l.pinGesperrtAm) throw new LinkGesperrtFehler();
  if (!freigabeGilt(freigabe, l.id, l.pinFassung)) throw new PinNoetigFehler();
}

/**
 * Welche Nachweise der Link annimmt. Zahlt eine öffentliche Stelle vollständig und direkt (Schalter am Link), nur deren Nachweis (Art. 5 Abs. 1
 * Buchst. c DSGVO). Steht nur am Interessenten, dass eine Stelle zahlen soll, kommt ihr Nachweis dazu: Ob sie alles übernimmt, ist dann noch
 * offen. Das gilt beim Öffnen, also auch für Links, die es schon gab (Paket „nachweis“). Pflicht ist keiner.
 */
async function erlaubteUnterlagen(l: Pick<GueltigerLink, "phase" | "einstellungen" | "interessentId" | "stand">): Promise<UnterlageArt[]> {
  if (l.phase !== "ENTSCHEIDUNG" || !l.interessentId || !l.stand) return [];
  if (l.einstellungen.oeffentlicheStelle) return ["KOSTENUEBERNAHME"];
  return (await zahltAmt(db, l.interessentId, l.stand)) ? ["KOSTENUEBERNAHME", "EINKOMMEN", "BONITAET"] : ["EINKOMMEN", "BONITAET"];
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
  const miete = [e.kaltmieteCent !== null && `Kaltmiete ${euroText(e.kaltmieteCent)}`, e.nebenkostenCent !== null && `Nebenkosten ${euroText(e.nebenkostenCent)}${e.heizkostenCent === null ? "" : ` (davon Heizkosten ${euroText(e.heizkostenCent)})`}`].filter(Boolean).join(", ");
  return [e.anschrift ? `${einheitText(w.art)} ${a.strasse}, ${a.plz} ${a.ort}` : `${einheitText(w.art)} in ${w.wohnobjekt.ort}`, groesse, miete].filter(Boolean);
}

export interface LinkAnsicht {
  phase: InteressentPhase;
  /** ohne Bezug zu einer Person (Aushang, Anzeige) */
  offen: boolean;
  mitPin: boolean;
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

/** Was die Seite zeigt; null bei jedem ungültigen Link. Mit PIN ohne Freigabe: `PinNoetigFehler` bzw. `LinkGesperrtFehler`. */
export async function oeffneLink(token: unknown, absender: string, freigabe: unknown = null): Promise<LinkAnsicht | null> {
  await begrenzeAbsender(absender);
  const l = await ladeGueltigen(db, token);
  if (!l) return null;
  const vermieter = await vermieterOhneBank(db, l.wohnungId);
  if (!vermieterVollstaendig(vermieter)) return null;
  verlangeFreigabe(l, freigabe);
  const offen = l.interessentId === null;
  const unterlagen = offen ? [] : await db.interessentUnterlage.findMany({ where: { linkId: l.id }, select: { id: true, art: true, mimeTyp: true, erstelltAm: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });
  const einheit = await einheitZeilen(l);
  // „Zuletzt geöffnet“ für die Verwaltung, höchstens einmal je Minute geschrieben
  const jetzt = new Date();
  await db.interessentLink.updateMany({ where: { id: l.id, OR: [{ zuletztGeoeffnetAm: null }, { zuletztGeoeffnetAm: { lt: new Date(jetzt.getTime() - OEFFNEN_ABSTAND_MS) } }] }, data: { zuletztGeoeffnetAm: jetzt } });
  return {
    phase: l.phase,
    offen,
    mitPin: l.pinHash !== null,
    verantwortliche: verantwortliche(vermieter),
    einheit,
    fragen: { haustiere: l.einstellungen.haustiereFragen, einkommenArt: l.einstellungen.einkommenArt, schwelleCent: l.einstellungen.schwelleCent },
    gueltigBis: l.laeuftAbAm,
    angaben: offen ? null : leseAngaben(l.phase, l.angaben),
    angabenAm: offen ? null : l.angabenAm,
    unterlagenArten: await erlaubteUnterlagen(l),
    unterlagen,
  };
}

/**
 * Prüft die PIN eines Links und gibt die Freigabe für das Cookie zurück; null, wenn der Link keine PIN hat. Jeder Versuch wird unter der
 * Zeilensperre gezählt, BEVOR gerechnet wird; der letzte erlaubte sperrt schon dabei. Erst die richtige PIN nimmt beides zurück – nie eine
 * Sperre, die ein anderer Versuch gesetzt hat. Bricht der Ablauf dazwischen ab, bleibt der Versuch gezählt.
 */
export async function pruefeLinkPin(token: unknown, absender: string, eingabe: unknown): Promise<Freigabe | null> {
  await begrenzeAbsender(absender);
  const vorher = await ladeGueltigen(db, token);
  if (!vorher || !vermieterVollstaendig(await vermieterOhneBank(db, vorher.wohnungId))) throw new LinkUngueltigFehler();
  if (vorher.pinHash === null) return null;
  if (vorher.pinGesperrtAm) throw new LinkGesperrtFehler();
  const pin = typeof eingabe === "string" ? eingabe.replace(/\s/g, "") : "";
  if (!new RegExp(`^\\d{${PIN_STELLEN}}$`).test(pin)) throw new EingabeFehler({ pin: `Bitte die ${PIN_STELLEN} Ziffern der PIN eingeben.` });

  const unterSperre = async (tx: Tx) => {
    await tx.$queryRaw`SELECT id FROM "InteressentLink" WHERE id = ${vorher.id} FOR UPDATE`;
    const l = await ladeGueltigen(tx, token);
    if (!l || l.id !== vorher.id || l.pinHash === null) throw new LinkUngueltigFehler();
    return { ...l, pinHash: l.pinHash };
  };
  const versuch = await db.$transaction(async (tx) => {
    const l = await unterSperre(tx);
    if (l.pinGesperrtAm) throw new LinkGesperrtFehler();
    const nr = l.pinFehlversuche + 1;
    await tx.interessentLink.update({ where: { id: l.id }, data: { pinFehlversuche: nr, ...(nr >= MAX_PIN_VERSUCHE && { pinGesperrtAm: new Date() }) }, select: { id: true } });
    return { nr, hash: l.pinHash, fassung: l.pinFassung };
  });
  const letzter = versuch.nr >= MAX_PIN_VERSUCHE;
  if (!(await pruefePasswort(pin, versuch.hash))) {
    if (!letzter) throw new EingabeFehler({ pin: "Diese PIN stimmt nicht." }, "Diese PIN stimmt nicht.");
    if (vorher.interessentId) await db.$transaction((tx) => oeffentlicherEintrag(tx, "link-gesperrt", "Interessent", vorher.interessentId!, { phase: vorher.phase, linkId: vorher.id }));
    throw new LinkGesperrtFehler();
  }
  await db.$transaction(async (tx) => {
    const l = await unterSperre(tx);
    // Inzwischen neue PIN oder entsperrt: Diese Eingabe gehört zu einem früheren Stand.
    if (l.pinFassung !== versuch.fassung) throw new EingabeFehler({ pin: "Diese PIN stimmt nicht." }, "Diese PIN stimmt nicht.");
    if (l.pinGesperrtAm && !letzter) throw new LinkGesperrtFehler();
    await tx.interessentLink.update({ where: { id: l.id }, data: { pinFehlversuche: 0, pinGesperrtAm: null }, select: { id: true } });
  });
  return erstelleFreigabe(vorher.id, versuch.fassung);
}

/**
 * Verlängert eine noch gültige Freigabe (gleitend, solange jemand das Formular ausfüllt); null bei Links ohne PIN. `absender` null: Der
 * Aufruf ist schon gezählt (direkt nach einer erfolgreichen Speicherung). */
export async function verlaengereFreigabe(token: unknown, absender: string | null, freigabe: unknown): Promise<Freigabe | null> {
  if (absender !== null) await begrenzeAbsender(absender);
  const l = await ladeGueltigen(db, token);
  if (!l) throw new LinkUngueltigFehler();
  if (l.pinHash === null) return null;
  verlangeFreigabe(l, freigabe);
  return erstelleFreigabe(l.id, l.pinFassung);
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

/** Gültigkeit, PIN-Freigabe und Begrenzung unter der Sperre des Links noch einmal prüfen und die Speicherung zählen. */
async function inTx(tx: Tx, token: unknown, freigabe: unknown, vorher: GueltigerLink): Promise<GueltigerLink> {
  const linkId = vorher.id;
  // Der offene Link zählt an der Neuvermietung mit: deren Sperre zuerst, wie beim Abschließen.
  if (!vorher.interessentId) await sperreNeuvermietung(tx, vorher.neuvermietungId);
  // Erst der Interessent, dann der Link: dieselbe Reihenfolge wie Standwechsel, neuer Link und Löschen.
  if (vorher.interessentId) await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${vorher.interessentId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "InteressentLink" WHERE id = ${linkId} FOR UPDATE`;
  const l = await ladeGueltigen(tx, token);
  if (!l || l.id !== linkId) throw new LinkUngueltigFehler();
  verlangeFreigabe(l, freigabe);
  await begrenzeLink(tx, l);
  await tx.interessentEingang.create({ data: { linkId }, select: { id: true } });
  return l;
}

/** Prüfungen vor jeder Speicherung: Absender, Link, Vermieterangaben, PIN-Freigabe, Begrenzung. */
async function vorab(token: unknown, absender: string, freigabe: unknown): Promise<GueltigerLink> {
  await begrenzeAbsender(absender);
  const l = await ladeGueltigen(db, token);
  if (!l || !vermieterVollstaendig(await vermieterOhneBank(db, l.wohnungId))) throw new LinkUngueltigFehler();
  verlangeFreigabe(l, freigabe);
  await begrenzeLink(db, l);
  return l;
}

const leseEingabe = (l: GueltigerLink, eingabe: unknown) =>
  l.phase === "BESICHTIGUNG" ? pruefe(besichtigungSchema, eingabe) : l.phase === "ANMIETUNG" ? pruefe(anmietungSchema(l.einstellungen), eingabe) : pruefe(entscheidungSchema, eingabe);

/** Speichert die Angaben zu einem Link: ersetzt die letzte Fassung bzw. legt beim offenen Link einen neuen Interessenten an. */
export async function speichereAngaben(token: unknown, absender: string, eingabe: unknown, freigabe: unknown = null): Promise<void> {
  const vorher = await vorab(token, absender, freigabe);
  const daten = leseEingabe(vorher, eingabe);
  await db.$transaction(async (tx) => {
    const l = await inTx(tx, token, freigabe, vorher);
    const jetzt = new Date();
    if (l.interessentId === null) {
      const d = pruefe(besichtigungSchema, eingabe);
      const x = await tx.interessent.create({
        data: { wohnungId: l.wohnungId, neuvermietungId: l.neuvermietungId, standSeit: heute(), offenerLinkId: l.id, wunschtermine: d.wunschtermine, angabenNeuAm: jetzt, personen: { create: { reihenfolge: 0, vorname: d.vorname, name: d.name, anschrift: d.anschrift, telefon: d.telefon, email: d.email } } },
        select: { id: true },
      });
      if (l.neuvermietungId) await tx.neuvermietung.update({ where: { id: l.neuvermietungId }, data: { anfragen: { increment: 1 } }, select: { id: true } });
      await tx.interessentVerlauf.create({ data: { interessentId: x.id, nachStand: "ANFRAGE" }, select: { id: true } });
      await oeffentlicherEintrag(tx, "anlegen", "Interessent", x.id, { wohnungId: l.wohnungId, linkId: l.id });
      return;
    }
    await tx.interessentLink.update({ where: { id: l.id }, data: { angaben: daten as unknown as Prisma.InputJsonValue, angabenAm: jetzt, angabenFassung: { increment: 1 } }, select: { id: true } });
    await tx.interessent.update({ where: { id: l.interessentId }, data: { angabenNeuAm: jetzt }, select: { id: true } });
    await oeffentlicherEintrag(tx, "angaben-eingegangen", "Interessent", l.interessentId, { phase: l.phase, linkId: l.id });
  });
}

/** Nimmt einen Nachweis an (nur Link nach der Entscheidung). */
export async function ladeNachweisHoch(token: unknown, absender: string, art: unknown, quellen: readonly DateiQuelle[], freigabe: unknown = null): Promise<void> {
  const vorher = await vorab(token, absender, freigabe);
  if (!vorher.interessentId || !(UNTERLAGE_ARTEN as readonly unknown[]).includes(art) || !(await erlaubteUnterlagen(vorher)).includes(art as UnterlageArt)) {
    throw new EingabeFehler({ datei: "Diese Unterlage wird über diesen Link nicht angenommen." }, "Diese Unterlage wird über diesen Link nicht angenommen.");
  }
  const gewaehlt = art as UnterlageArt;
  const interessentId = vorher.interessentId;
  await legeUnterlageAn({ interessentId, linkId: vorher.id, art: gewaehlt }, quellen, {
    pruefe: (tx) => inTx(tx, token, freigabe, vorher),
    danach: async (tx) => {
      await tx.interessent.update({ where: { id: interessentId }, data: { angabenNeuAm: new Date() }, select: { id: true } });
      await oeffentlicherEintrag(tx, "nachweis-eingegangen", "Interessent", interessentId, { art: gewaehlt, linkId: vorher.id });
    },
  });
}

/** Entfernt einen über DIESEN Link hochgeladenen Nachweis samt Datei. */
export async function entferneNachweis(token: unknown, absender: string, unterlageId: unknown, freigabe: unknown = null): Promise<void> {
  const vorher = await vorab(token, absender, freigabe);
  const id = typeof unterlageId === "string" ? unterlageId : "";
  const hash = await db.$transaction(async (tx) => {
    const l = await inTx(tx, token, freigabe, vorher);
    const u = l.interessentId ? await tx.interessentUnterlage.findFirst({ where: { id, linkId: l.id }, select: { id: true, sha256: true } }) : null;
    if (!u) throw new RegelFehler("Diese Datei gibt es nicht mehr.");
    await tx.interessentUnterlage.delete({ where: { id: u.id }, select: { id: true } });
    await oeffentlicherEintrag(tx, "nachweis-entfernt", "Interessent", l.interessentId!, { linkId: l.id });
    return u.sha256;
  });
  await raeumeDateiAuf(hash);
}
