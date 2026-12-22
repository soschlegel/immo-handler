// Ablage eines erzeugten Schreibens als Dokument am Mietverhältnis (Paket „kaution“: Zahlungserinnerung, Mahnung,
// Abrechnung der Mietkaution). Muster `mitAbgelegterDatei`: Ort und Recht prüft der Aufrufer vorher; Datei, Dokument
// (Kategorie Korrespondenz, nicht für Mieter freigegeben – die Freigabe setzt ein Mensch), die weitere Arbeit des
// Aufrufers und der AuditLog-Eintrag „exportieren“ entstehen in einer Transaktion unter der Sperre auf den Datei-Hash;
// bei jedem Fehler wird die Datei aufgeräumt.

import { datumZuEingabe } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { legeDateiAb, sha256 } from "@/server/speicher";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { erzeugeDokument, pruefeNeuesDokument, raeumeDateiAuf, sperreDatei } from "./dokumente";

export const dateinameTeil = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 60);

export async function mitSchreibenAmMv<T>(
  akteur: Akteur,
  mietverhaeltnisId: string,
  pdf: Buffer,
  a: { titel: string; dateiname: string; datum: Date; objektArt: string; vorlage: string },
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
      await auditEintrag(tx, akteur, "exportieren", a.objektArt, r.objektId, { dokumentId: dok.id, vorlage: a.vorlage, groesse: pdf.length });
      return { ...r.wert, dokumentId: dok.id };
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

/** Empfänger, Mietsache und Vermieter eines Schreibens am Mietverhältnis (Vermieter nur über `vermieterDerEinheit`). */
export async function briefDaten(mietverhaeltnisId: string) {
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({
    where: { id: mietverhaeltnisId },
    select: {
      wohnungId: true,
      mieter: { select: { name: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] },
      wohnung: { select: { art: true, bezeichnung: true, wohnobjekt: { select: { strasse: true, plz: true, ort: true } } } },
    },
  });
  const vermieter = (await vermieterDerEinheit(db, mv.wohnungId)).vermieter;
  const konto = vermieter.find((v) => v.iban);
  return {
    mieter: mv.mieter.map((m) => m.name),
    mietsache: { art: mv.wohnung.art, bezeichnung: mv.wohnung.bezeichnung, strasse: mv.wohnung.wohnobjekt.strasse, plz: mv.wohnung.wohnobjekt.plz, ort: mv.wohnung.wohnobjekt.ort },
    vermieter: vermieter.map((v) => ({ name: v.name, anschrift: v.anschrift, vertretenDurch: v.vertretenDurch, email: v.email, telefon: v.telefon })),
    bank: konto ? { iban: konto.iban!, kontoinhaber: konto.kontoinhaber, bank: konto.bank } : null,
  };
}
