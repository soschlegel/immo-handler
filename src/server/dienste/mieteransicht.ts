// „Mieterbereich ansehen“: erzeugt den einmaligen Link auf den Eingang der Mieter (Ablauf und Schutz: src/server/mieteransicht.ts). Nur mit
// gesetzter Mieter-Adresse, nur per Klick in der Web-Oberfläche, nie über REST oder MCP; wer das Mietverhältnis ändern darf.

import { mieterAdresse } from "@/lib/mieter-eingang";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ANSICHT_MS, ansichtPfad, erzeugeAnsichtToken } from "@/server/mieteransicht";

const UNBEKANNT = "Diesen Mieter gibt es nicht.";
const TAG_MS = 24 * 60 * 60 * 1000;

/** Vollständige Adresse mit Token; steht nur in dieser einen Antwort. */
export async function erzeugeMieterAnsicht(akteur: Akteur, mieterId: string): Promise<{ url: string; laeuftAbAm: Date }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const m = await db.mieter.findUnique({ where: { id: mieterId }, select: { mietverhaeltnisId: true } });
  if (!m) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: m.mietverhaeltnisId }, "aendern", UNBEKANNT);
  const adresse = mieterAdresse();
  if (!adresse) throw new RegelFehler("Das geht erst, wenn die Mieter-Adresse eingestellt ist (MIETER_URL).");
  const { token, hash } = erzeugeAnsichtToken();
  const jetzt = Date.now();
  const laeuftAbAm = new Date(jetzt + ANSICHT_MS);
  await db.$transaction(async (tx) => {
    // Erledigtes braucht niemand mehr; das AuditLog behält, wer wann eine Ansicht geöffnet hat.
    await tx.mieterAnsicht.deleteMany({ where: { laeuftAbAm: { lt: new Date(jetzt - TAG_MS) } } });
    const a = await tx.mieterAnsicht.create({ data: { mieterId, tokenHash: hash, laeuftAbAm, erstelltVonId: akteur.nutzer.id }, select: { id: true } });
    await auditEintrag(tx, akteur, "ansicht-erzeugen", "Mieter", mieterId, { ansichtId: a.id, mietverhaeltnisId: m.mietverhaeltnisId, laeuftAbAm: laeuftAbAm.toISOString() });
  });
  return { url: `${adresse}${ansichtPfad(token)}`, laeuftAbAm };
}
