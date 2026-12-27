// Ablauf einer erfassten Kündigung (Paket „kuendigung“): bestätigen (setzt das Mietende), zurücknehmen (stellt das vorige
// Ende wieder her) und das Schreiben „Bestätigung Ihrer Kündigung“ an die Mieter. Regeln: src/lib/kuendigung/regeln.ts.
//
// Haben beide Seiten gekündigt, gilt das frühere Ende (Regel 6). Vor jedem Ändern des Endes wird das Mietverhältnis gesperrt,
// damit zwei gleichzeitige Bestätigungen den Stand der jeweils anderen sehen.
//
// Alles nur ein Mensch in der Web-Oberfläche ab EDITOR. Das Mietende ändert allein `setzeMietendeInTx`: Belegung der Einheit
// und die Rückfrage zu versendeten Abrechnungen (`mietzeitBestaetigt`) gelten wie beim Beenden. Nichts wird verschickt.

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { endeBeimBestaetigen, endeNachRuecknahme, MELDUNG_BEGRUENDUNG, MELDUNG_ENDE_FEHLT, vermieterEndeGilt, VON_GENITIV } from "@/lib/kuendigung/regeln";
import { BESTAETIGUNG_TITEL, BESTAETIGUNG_VORLAGE, baueBestaetigung } from "@/lib/kuendigung/schreiben";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { andereOffene, ladeOffeneKuendigungen } from "@/server/kuendigung/offene";
import { briefAlsPdf } from "@/server/pdf/brief";
import type { UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { holeAuszugAufgaben } from "./auszug-aufgaben";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { holeKuendigung, UNBEKANNT_KUENDIGUNG } from "./kuendigungen";
import { setzeMietendeInTx } from "./mietverhaeltnisse";
import { briefDaten, dateinameTeil, mitSchreibenAmMv } from "./schreiben-ablage";
import { datumOpt, jaNeinOpt, optText } from "./schemata";

export const MELDUNG_NUR_WEB = "Kündigungen bestätigt oder nimmt nur ein Mensch in der Web-Oberfläche zurück, ebenso das Schreiben an die Mieter – kein API-Key oder Assistent.";
export const MELDUNG_NUR_MIETER = "Das Schreiben „Bestätigung Ihrer Kündigung“ gibt es nur, wenn der Mieter gekündigt hat.";
const MELDUNG_ERST_BESTAETIGEN = "Bitte die Kündigung zuerst bestätigen; das Schreiben nennt das Mietende.";

export const MELDUNG_ENDE_FRUEHER = "Wegen der Kündigung des Vermieters gilt ein früheres Mietende. Bitte die Seite neu laden und den Hinweis im Dialog lesen.";

export const MELDUNG_ENDE_ANDERS = "Das Mietende nach dem Zurücknehmen ist ein anderes, als der Dialog gezeigt hat. Bitte die Seite neu laden und den Text im Dialog lesen.";

const ablaufSchema = z.object({ mietzeitBestaetigt: jaNeinOpt() });
/** `ende`: das im Dialog genannte Mietende nach dem Zurücknehmen (leer = kein Ende) */
const ruecknahmeSchema = ablaufSchema.extend({ ende: datumOpt() });

async function lade(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
  const k = await holeKuendigung(akteur, id);
  await verlangeOrt(akteur, { mietverhaeltnisId: k.mietverhaeltnisId }, "aendern", UNBEKANNT_KUENDIGUNG);
  return k;
}

/** Sperrt das Mietverhältnis und liest sein Ende und die offene Kündigung der anderen Seite. */
async function sperreStand(tx: Tx, k: { id: string; status: string; mietverhaeltnisId: string }) {
  await tx.$queryRaw`SELECT id FROM "Mietverhaeltnis" WHERE id = ${k.mietverhaeltnisId} FOR UPDATE`;
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id: k.mietverhaeltnisId }, select: { ende: true } });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT_KUENDIGUNG);
  return { heutigesEnde: mv.ende, andere: andereOffene(await ladeOffeneKuendigungen(tx, k.mietverhaeltnisId), k) };
}

/**
 * Bestätigt die Kündigung und setzt das Mietende; hält Rechenweg, berechnetes und voriges Ende fest. Ist auch die Kündigung der
 * anderen Seite bestätigt, setzt sie das Ende nur, wenn ihres früher liegt. `hinweis` sagt, was dann gilt.
 */
export async function bestaetigeKuendigung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  const k = await lade(akteur, id);
  const version = pruefeVersion(baseVersion);
  const { mietzeitBestaetigt } = pruefe(ablaufSchema, eingabe);
  if (k.status !== "ERFASST") throw new RegelFehler("Diese Kündigung ist nicht mehr offen. Bitte die Seite neu laden.");
  if (!k.mietende) throw new RegelFehler(MELDUNG_ENDE_FEHLT);
  if (k.begruendungFehlt) throw new RegelFehler(MELDUNG_BEGRUENDUNG);
  const eigenes = k.mietende;
  const r = await db.$transaction(async (tx) => {
    const { heutigesEnde, andere } = await sperreStand(tx, k);
    const danach = endeBeimBestaetigen(eigenes, heutigesEnde, andere);
    // Stammt das heutige Ende aus der Kündigung der anderen Seite, ist „voriges Ende“ das vor beiden: So gilt es wieder, wenn
    // beide zurückgenommen sind, gleich in welcher Reihenfolge.
    const ausAnderer = andere?.status === "BESTAETIGT" && andere.gesetztesEnde?.getTime() === heutigesEnde?.getTime();
    const vorigesEnde = ausAnderer ? andere.vorigesEnde : heutigesEnde;
    if (danach.aendern) await setzeMietendeInTx(tx, akteur, k.mietverhaeltnisId, { ende: danach.ende, mietzeitBestaetigt, anlass: { kuendigungId: id } });
    const { count } = await tx.kuendigung.updateMany({
      where: { id, version, status: "ERFASST" },
      data: { status: "BESTAETIGT", bestaetigtAm: heute(), bestaetigtUm: new Date(), gesetztesEnde: eigenes, vorigesEnde, vorigesAusAnderer: ausAnderer, berechnetesEnde: k.berechnetesEnde, rechenweg: k.rechenweg.join("\n"), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.kuendigung.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_KUENDIGUNG);
    await auditEintrag(tx, akteur, "bestaetigen", "Kuendigung", id, { mietverhaeltnisId: k.mietverhaeltnisId, ende: formatiereDatum(eigenes), endeGeaendert: danach.aendern });
    return { ...danach, heutigesEnde, andere };
  });
  const zweite = r.andere?.status === "BESTAETIGT" ? r.andere : null;
  const hinweis = !zweite
    ? null
    : r.aendern
      ? `Es gilt das frühere Ende: Das Mietende ist jetzt der ${formatiereDatum(r.ende)}${r.heutigesEnde ? ` statt ${formatiereDatum(r.heutigesEnde)}` : ""}.`
      : `Das Mietende bleibt der ${formatiereDatum(r.ende)}${zweite.gesetztesEnde?.getTime() === r.ende.getTime() ? ` (Kündigung ${VON_GENITIV[zweite.von]})` : ""}, nach dieser Kündigung wäre es der ${formatiereDatum(eigenes)}.`;
  const zuSpaet = zweite && r.aendern ? ((await holeAuszugAufgaben(akteur, k.mietverhaeltnisId))?.zuSpaet.length ?? 0) : 0;
  return { mietverhaeltnisId: k.mietverhaeltnisId, ende: r.ende, endeGeaendert: r.aendern, hinweis, aufgabenZuSpaet: zuSpaet };
}

/**
 * Nimmt die Kündigung zurück. Ein von ihr gesetztes Mietende entfällt bzw. es gilt das zuvor gesetzte oder das der anderen
 * Seite (Regel 7) – nur, wenn der Dialog genau dieses gezeigt hat. Aufgaben und Schreiben bleiben (Hinweis).
 */
export async function nimmKuendigungZurueck(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  const k = await lade(akteur, id);
  const version = pruefeVersion(baseVersion);
  const { mietzeitBestaetigt, ende: gezeigt } = pruefe(ruecknahmeSchema, eingabe);
  if (k.status === "ZURUECKGENOMMEN") throw new RegelFehler("Diese Kündigung ist schon zurückgenommen.");
  return db.$transaction(async (tx) => {
    const { heutigesEnde, andere } = await sperreStand(tx, k);
    const danach = endeNachRuecknahme(k, heutigesEnde, andere);
    if (k.status === "BESTAETIGT" && gezeigt?.getTime() !== danach.ende?.getTime()) throw new RegelFehler(MELDUNG_ENDE_ANDERS);
    if (danach.aendern) await setzeMietendeInTx(tx, akteur, k.mietverhaeltnisId, { ende: danach.ende, mietzeitBestaetigt, anlass: { kuendigungId: id } });
    const { count } = await tx.kuendigung.updateMany({
      where: { id, version, status: k.status },
      data: { status: "ZURUECKGENOMMEN", zurueckgenommenAm: heute(), ...(k.status === "ERFASST" ? { berechnetesEnde: k.berechnetesEnde, rechenweg: k.rechenweg.join("\n") } : {}), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.kuendigung.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_KUENDIGUNG);
    await auditEintrag(tx, akteur, "zuruecknehmen", "Kuendigung", id, { mietverhaeltnisId: k.mietverhaeltnisId, endeGeaendert: danach.aendern });
    const aufgaben = await tx.aufgabe.count({ where: { kuendigungId: id, status: { not: "ERLEDIGT" } } });
    return { mietverhaeltnisId: k.mietverhaeltnisId, hinweis: danach.hinweis, offeneAufgaben: aufgaben };
  });
}

const schreibenSchema = z.object({
  /** Datum des Schreibens (leer = heute) */
  datum: datumOpt(),
  zusatz: optText(1000),
  /** das im Dialog genannte geltende Mietende; nötig, wenn es wegen der Kündigung des Vermieters früher liegt */
  geltendesEnde: datumOpt(),
});

/**
 * Erzeugt „Bestätigung Ihrer Kündigung“ als PDF am Mietverhältnis (Korrespondenz, nicht für Mieter freigegeben). Bestimmt die
 * Kündigung des Vermieters das Ende, nennt der Text beide Tage – nur, wenn der Dialog das geltende Ende gezeigt hat.
 */
export async function erzeugeKuendigungsbestaetigung(akteur: Akteur, id: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer) {
  const k = await lade(akteur, id);
  const d = pruefe(schreibenSchema, eingabe);
  if (k.von !== "MIETER") throw new RegelFehler(MELDUNG_NUR_MIETER);
  if (k.status !== "BESTAETIGT" || !k.gesetztesEnde) throw new RegelFehler(MELDUNG_ERST_BESTAETIGEN);
  const datum = d.datum ?? heute();
  if (datum.getTime() < k.zugangAm.getTime()) throw new RegelFehler("Das Schreiben kann nicht vor dem Zugang der Kündigung datiert sein.", "datum");
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({
    where: { id: k.mietverhaeltnisId },
    select: {
      ende: true,
      kautionCent: true,
      mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true }, orderBy: { gueltigAb: "asc" } },
      uebergabeprotokolle: { where: { art: "AUSZUG", status: "ABGESCHLOSSEN" }, select: { datum: true }, orderBy: { datum: "desc" }, take: 1 },
    },
  });
  // Das Schreiben nennt das Ende, das am Mietverhältnis steht – ist es nach dem Bestätigen geändert, gilt das neue.
  if (!mv.ende) throw new RegelFehler("Am Mietverhältnis steht kein Ende mehr. Bitte die Kündigung zurücknehmen oder das Ende wieder eintragen.");
  const andere = andereOffene(await ladeOffeneKuendigungen(db, k.mietverhaeltnisId), k);
  const frueher = vermieterEndeGilt(k, mv.ende, andere);
  if (frueher && d.geltendesEnde?.getTime() !== mv.ende.getTime()) throw new RegelFehler(MELDUNG_ENDE_FRUEHER);
  const stufe = stufeAm(mv.mietstufen, mv.ende.getTime() < datum.getTime() ? mv.ende : datum);
  const brief = await briefDaten(k.mietverhaeltnisId, datum);
  const schreiben = baueBestaetigung({
    vermieter: brief.vermieter,
    mieter: brief.mieter,
    mietsache: brief.mietsache,
    empfaenger: brief.empfaenger,
    datum,
    datumSchreiben: k.datumSchreiben,
    zugangAm: k.zugangAm,
    ende: mv.ende,
    nachMieterkuendigung: frueher ? { ende: k.gesetztesEnde, vermieterSchreibenVom: andere?.datumSchreiben ?? null } : null,
    zurueckgegebenAm: mv.uebergabeprotokolle[0]?.datum ?? null,
    mitKaution: (mv.kautionCent ?? 0) > 0,
    mitVorauszahlung: (stufe?.nebenkostenVorauszahlungCent ?? 0) > 0,
    zusatz: d.zusatz,
  });
  const unterschrift = await einsetzer?.lade("KUENDIGUNGSBESTAETIGUNG", brief.absenderIds);
  const pdf = await briefAlsPdf(schreiben, { thema: BESTAETIGUNG_TITEL, unterschrift: unterschrift?.bild });
  return mitSchreibenAmMv(
    akteur,
    k.mietverhaeltnisId,
    pdf,
    {
      titel: `Bestätigung der Kündigung vom ${formatiereDatum(datum)} – ${brief.mieter.map((m) => m.name).join(", ")}`,
      dateiname: `Kuendigungsbestaetigung_${dateinameTeil(brief.mietsache.bezeichnung)}_${formatiereDatum(datum).replace(/\./g, "-")}.pdf`,
      datum,
      objektArt: "Kuendigung",
      vorlage: BESTAETIGUNG_VORLAGE.version,
      unterschrift,
    },
    async (tx, dokumentId) => {
      // Ohne neue Version: Das Schreiben ändert an der Kündigung nichts, offene Formulare bleiben gültig.
      await tx.kuendigung.update({ where: { id }, data: { bestaetigungDokumentId: dokumentId, bestaetigungEnde: mv.ende } });
      return { objektId: id, wert: { mietverhaeltnisId: k.mietverhaeltnisId } };
    },
  );
}
