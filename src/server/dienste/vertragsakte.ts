// Vertragsakte eines Mietverhältnisses (Paket „vertrag“): erzeugte Verträge mit Zustand, unterschriebenem Exemplar,
// Nachträgen und Anlagen, der extern erstellte Vertrag, der geltende Vertrag und die Erinnerung. Ab VIEWER; für die
// Mietvertragsseite, die Liste am Mietverhältnis und die Antwort von get_mietverhaeltnis.

import { heute } from "@/lib/datum";
import { leseAngaben } from "@/lib/mietvertrag/angaben";
import { geltenderVertrag, unterschriftErinnerung, vertragsZustand } from "@/lib/mietvertrag/unterschrift";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { ladeUnterschriftStaende } from "@/server/mietvertrag/unterschrift-stand";
import { listeVertragsdokumente, type Vertragsdokument } from "./vertragsdokumente";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

/** Namen der Vertragsparteien aus den Angaben eines Entwurfs (für die Ankreuzfelder „wer hat unterschrieben“). */
function parteienAusAngaben(roh: unknown): { vermieter: string[]; mieter: string[] } {
  const a = leseAngaben(roh);
  const vermieter = [a.vermieter.name, ...a.weitereVermieter.map((v) => v.name)].map((n) => n.trim()).filter(Boolean);
  return { vermieter, mieter: a.mieter.map((m) => m.name.trim()).filter(Boolean) };
}

export interface AkteVertrag {
  /** Id des Entwurfs; null = extern erstellter Vertrag */
  id: string | null;
  erzeugtAm: Date | null;
  /** erzeugtes PDF, nie das unterschriebene Exemplar */
  dokumentId: string | null;
  /** Das erzeugte PDF trägt das Unterschriftsbild des Vermieters (Paket „vertragpdf“); nur für Texte, der Zustand hängt nicht daran */
  mitBild: boolean;
  erinnerungAus: boolean;
  namen: { vermieter: string[]; mieter: string[] };
  zustand: ReturnType<typeof vertragsZustand>["zustand"];
  dokumentGeloescht: boolean;
  exemplar: Vertragsdokument | null;
  weitere: Vertragsdokument[];
}

export async function ladeVertragsakte(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id: mietverhaeltnisId },
    select: { wohnungId: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
  });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  const [eintraege, entwuerfe, vermieter, staende] = await Promise.all([
    listeVertragsdokumente(akteur, mietverhaeltnisId),
    db.mietvertragsentwurf.findMany({
      where: { mietverhaeltnisId, status: "ERZEUGT" },
      select: { id: true, erzeugtAm: true, dokumentId: true, unterschriftErinnerungAus: true, angaben: true, dokument: { select: { mitUnterschriftsbild: true } } },
      orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }],
    }),
    vermieterDerEinheit(db, mv.wohnungId),
    ladeUnterschriftStaende({ id: mietverhaeltnisId }),
  ]);
  const zu = (entwurfId: string | null) => {
    const eigene = eintraege.filter((e) => e.mietvertragsentwurfId === entwurfId);
    const exemplar = eigene.find((e) => e.art === "VERTRAG") ?? null;
    return { exemplar, weitere: eigene.filter((e) => e.art !== "VERTRAG"), ...vertragsZustand(entwurfId ? "ERZEUGT" : null, exemplar) };
  };
  const vertraege: AkteVertrag[] = entwuerfe.map((e) => ({
    id: e.id,
    erzeugtAm: e.erzeugtAm,
    dokumentId: e.dokumentId,
    mitBild: e.dokument?.mitUnterschriftsbild ?? false,
    erinnerungAus: e.unterschriftErinnerungAus,
    namen: parteienAusAngaben(e.angaben),
    ...zu(e.id),
  }));
  const externTeile = zu(null);
  const extern: AkteVertrag | null =
    externTeile.exemplar || externTeile.weitere.length > 0
      ? {
          id: null,
          erzeugtAm: null,
          dokumentId: null,
          mitBild: false,
          erinnerungAus: false,
          namen: { vermieter: vermieter.vermieter.map((v) => v.name), mieter: mv.mieter.map((m) => m.name) },
          ...externTeile,
        }
      : null;
  const stand = staende.get(mietverhaeltnisId);
  return {
    vertraege,
    extern,
    /** Namen für einen extern erstellten Vertrag (heutige Vermieter der Einheit, Mieter des Mietverhältnisses) */
    namenExtern: { vermieter: vermieter.vermieter.map((v) => v.name), mieter: mv.mieter.map((m) => m.name) },
    geltend: geltenderVertrag(eintraege),
    erinnerung: stand ? unterschriftErinnerung(stand, heute()) : null,
  };
}

export type Vertragsakte = Awaited<ReturnType<typeof ladeVertragsakte>>;
