// Vorgang beim Speichern bestimmen (Paket „vorgang“): eine Stelle für E-Mails und Dokumente. Fehlt die Angabe, bleibt der bisherige Vorgang – es
// sei denn, der Ort ändert sich und er passt nicht mehr dazu: Dann wird er gelöst (der Dialog sagt es vorher). Eine ausdrückliche Angabe,
// die nicht zum Ort passt, ist ein Fehler. Verlangt ist das Recht zum Ändern am Eintrag (prüft der Aufrufer) und am Vorgang.

import type { SchadenDokumentRolle } from "@/generated/prisma/client";
import { leseVorgang, passtZumOrt, VORGANG_ARTEN, VORGANG_TEXT, vorgangFelder, gleicherVorgang, type Vorgang, type VorgangFelder } from "@/lib/vorgang/vorgang";
import type { Ort } from "@/lib/dokument-ort";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import type { Tx } from "@/server/db";
import { ladeVorgang, ladeVorgangsLage, lageVonOrt } from "./laden";

export const MELDUNG_VORGANG_ANGABE = `Bitte einen Vorgang als „art:id“ angeben (${VORGANG_ARTEN.join(", ")}). Eine Abrechnung ist der Ort (abrechnungId).`;
export const MELDUNG_VORGANG_UNBEKANNT = "Diesen Vorgang gibt es nicht.";
export const MELDUNG_VORGANG_OHNE_ORT = "Einen Vorgang gibt es nur zusammen mit einem Ort. Bitte zuerst den Ort wählen.";
export const MELDUNG_VORGANG_VERBORGEN = "Dieser Eintrag gehört schon zu einem Vorgang, den Sie nicht sehen dürfen. Ändern kann das nur, wer ihn sieht.";
export const MELDUNG_VORGANG_NUR_LESEN = "Diesen Vorgang dürfen Sie nur lesen.";
export const passtNichtMeldung = (v: Vorgang) => `${VORGANG_TEXT[v.art].diesen} gibt es nicht an diesem Ort. Bitte einen Vorgang desselben Hauses bzw. derselben Einheit wählen.`;

/** `vorgang` aus einer Eingabe: fehlt = nicht angegeben (undefined), leer oder null = keiner. */
export function leseVorgangAngabe(roh: Record<string, unknown>): Vorgang | null | undefined {
  const w = roh.vorgang;
  if (w === undefined) return undefined;
  if (w === null || w === "") return null;
  const v = leseVorgang(w);
  if (!v) throw new EingabeFehler({ vorgang: MELDUNG_VORGANG_ANGABE }, MELDUNG_VORGANG_ANGABE);
  return v;
}

export async function passtNoch(tx: Tx, v: Vorgang, ort: Ort | null): Promise<boolean> {
  if (!ort) return false;
  const lage = await lageVonOrt(tx, ort);
  const vorgang = lage && (await ladeVorgangsLage(tx, v));
  return !!lage && !!vorgang && passtZumOrt(lage, vorgang);
}

/** Vorgang nach der Änderung. `ort` = der Ort danach. */
export async function bestimmeVorgangInTx(
  tx: Tx,
  akteur: Akteur,
  p: { bisher: Vorgang | null; ort: Ort | null; ortGeaendert: boolean; angabe: Vorgang | null | undefined },
): Promise<Vorgang | null> {
  const { bisher, ort, angabe } = p;
  if (angabe === undefined) return bisher && p.ortGeaendert && !(await passtNoch(tx, bisher, ort)) ? null : bisher;
  if (gleicherVorgang(angabe, bisher) && !p.ortGeaendert) return bisher;
  const s = await ladeSicht(akteur);
  if (bisher && !gleicherVorgang(angabe, bisher) && !(await ladeVorgang(tx, s, bisher))) throw new RegelFehler(MELDUNG_VORGANG_VERBORGEN, "vorgang");
  if (angabe === null) return null;
  if (!ort) throw new EingabeFehler({ vorgang: MELDUNG_VORGANG_OHNE_ORT });
  if (!(await ladeVorgang(tx, s, angabe))) throw new EingabeFehler({ vorgang: MELDUNG_VORGANG_UNBEKANNT });
  if (!(await ladeVorgang(tx, s, angabe, "aendern"))) throw new VerbotenFehler(MELDUNG_VORGANG_NUR_LESEN);
  if (!(await passtNoch(tx, angabe, ort))) throw new EingabeFehler({ vorgang: passtNichtMeldung(angabe) });
  return angabe;
}

/** Spalten eines Dokuments nach dem Wechsel; die Rolle am Schaden (Angebot, Rechnung …) gilt nur innerhalb desselben Schadens. */
export function dokumentVorgangFelder(bisher: { schadenId: string | null; schadenRolle: SchadenDokumentRolle | null } | null, neu: Vorgang | null): VorgangFelder & { schadenRolle: SchadenDokumentRolle | null } {
  const rolle = neu?.art !== "schaden" ? null : bisher?.schadenId === neu.id ? (bisher.schadenRolle ?? "SONSTIGES") : "SONSTIGES";
  return { ...vorgangFelder(neu), schadenRolle: rolle };
}

/** Ein neuer Eintrag am Schaden zählt als Bewegung (für „ohne Bewegung“), wie beim Verknüpfen am Schaden selbst. */
export async function merkeBewegungInTx(tx: Tx, bisher: Vorgang | null, neu: Vorgang | null): Promise<void> {
  if (neu?.art === "schaden" && !gleicherVorgang(bisher, neu)) await tx.schaden.update({ where: { id: neu.id }, data: { bewegtAm: new Date() }, select: { id: true } });
}
