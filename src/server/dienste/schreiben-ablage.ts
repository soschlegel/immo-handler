// Ablage eines erzeugten Schreibens als Dokument am Mietverhältnis (Paket „kaution“: Zahlungserinnerung, Mahnung,
// Abrechnung der Mietkaution). Muster `mitAbgelegterDatei`: Ort und Recht prüft der Aufrufer vorher; Datei, Dokument
// (Kategorie Korrespondenz, nicht für Mieter freigegeben – die Freigabe setzt ein Mensch), die weitere Arbeit des
// Aufrufers und der AuditLog-Eintrag „exportieren“ entstehen in einer Transaktion unter der Sperre auf den Datei-Hash;
// bei jedem Fehler wird die Datei aufgeräumt.

import { bankFuerSchreiben } from "@/lib/schreiben/bankverbindung";
import { datumZuEingabe } from "@/lib/datum";
import { BRIEF_MIETER_AUSWAHL } from "@/lib/schreiben/anrede";
import { empfaengerAnschrift, mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { legeDateiAb, sha256 } from "@/server/speicher";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { ladeOrtsBank } from "@/server/schreiben/bank";
import type { EingesetzteUnterschrift } from "@/server/unterschrift/einsetzer";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";

export const dateinameTeil = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 60);

export async function mitSchreibenAmMv<T>(
  akteur: Akteur,
  mietverhaeltnisId: string,
  pdf: Buffer,
  a: { titel: string; dateiname: string; datum: Date; objektArt: string; vorlage: string; /** Paket „unterschrift“: eingesetztes Bild, wird am Dokument und im AuditLog vermerkt */ unterschrift?: EingesetzteUnterschrift },
  arbeit: (tx: Tx, dokumentId: string) => Promise<{ objektId: string; wert: T }>,
): Promise<T & { dokumentId: string }> {
  const hash = sha256(pdf);
  const neu = pruefeNeuesDokument({ titel: a.titel.slice(0, 200), kategorie: "KORRESPONDENZ", datum: datumZuEingabe(a.datum), mietverhaeltnisId });
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const dok = await erzeugeDokument(tx, akteur, neu, { hash, dateiname: a.dateiname, mimeTyp: "application/pdf", groesse: pdf.length }, { herkunft: a.objektArt });
      const r = await arbeit(tx, dok.id);
      await auditEintrag(tx, akteur, "exportieren", a.objektArt, r.objektId, { dokumentId: dok.id, vorlage: a.vorlage, groesse: pdf.length, ...a.unterschrift?.vermerk });
      await a.unterschrift?.halteFest(tx, { dokumentId: dok.id });
      return { ...r.wert, dokumentId: dok.id };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

/**
 * Empfänger, Mietsache und Vermieter eines Schreibens am Mietverhältnis (Vermieter nur über `vermieterDerEinheit`).
 * Die Anschrift im Anschriftfeld bestimmt `empfaengerAnschrift` zum Datum des Schreibens (Paket „schreiben“).
 */
export async function briefDaten(mietverhaeltnisId: string, datum: Date) {
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({
    where: { id: mietverhaeltnisId },
    select: {
      wohnungId: true,
      ende: true,
      anschriftNachAuszugStrasse: true,
      anschriftNachAuszugPlz: true,
      anschriftNachAuszugOrt: true,
      mieter: { select: BRIEF_MIETER_AUSWAHL, orderBy: MIETER_REIHENFOLGE },
      wohnung: { select: { art: true, bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } } },
    },
  });
  const vermieter = (await vermieterDerEinheit(db, mv.wohnungId)).vermieter;
  const mietsache = { art: mv.wohnung.art, bezeichnung: mv.wohnung.bezeichnung, ...mietsacheAnschrift(mv.wohnung, mv.wohnung.wohnobjekt) };
  const empfaenger = empfaengerAnschrift(
    { mietsache, ende: mv.ende, neu: { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt } },
    datum,
  );
  return {
    mieter: mv.mieter,
    mietsache,
    empfaenger: empfaenger.anschrift,
    empfaengerQuelle: empfaenger.quelle,
    vermieter: vermieter.map((v) => ({ name: v.name, personenart: v.personenart, anschrift: v.anschrift, vertretenDurch: v.vertretenDurch, email: v.email, telefon: v.telefon })),
    /** Ids der Vermieter (Betreiber ohne Id), für das Unterschriftsbild */
    absenderIds: vermieter.map(({ id }) => ({ id })),
    bank: bankFuerSchreiben(await ladeOrtsBank(db, mv.wohnungId), vermieter),
  };
}
