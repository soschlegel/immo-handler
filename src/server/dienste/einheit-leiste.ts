// Angaben für die Kopfzeile je Wohnung (Paket „kopfzeile“, Regeln in src/lib/einheit-leiste.ts). Nur lesen, ab VIEWER; eine Abfrage der Einheit mit
// fester Feldauswahl (bei Vertrag, Übergabe, Neuvermietung und Interessent vorher eine über deren Id). Alle Ziele gehören zur selben Einheit: Wer sie sieht, sieht auch sie. Vertragsseiten und Schritte zum Anlegen bekommt nur,
// wer hier in der Web-Oberfläche ändern darf; Entwürfe des Mietvertrags sind für andere wie nicht vorhanden (wie am Mietverhältnis).

import type { Prisma } from "@/generated/prisma/client";
import type { LeistenAngaben, LeistenMietverhaeltnis, LeistenSeite } from "@/lib/einheit-leiste";
import { interessentName } from "@/lib/interessenten/regeln";
import { geltenderVertrag } from "@/lib/mietvertrag/unterschrift";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { rechteAmOrt, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

const UNBEKANNT = "Diese Seite gibt es nicht.";

const MV_AUSWAHL = {
  id: true,
  beginn: true,
  ende: true,
  mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
  mietvertragsentwuerfe: { select: { id: true, status: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] },
  vertragsunterschriften: {
    where: { art: "VERTRAG" },
    select: { id: true, art: true, mietvertragsentwurfId: true, dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true, unterschriebenAm: true, erstelltAm: true },
  },
  _count: { select: { dokumente: { where: { kategorie: "MIETVERTRAG" } } } },
  neuvermietungen: { where: { abgeschlossenAm: { not: null } }, select: { id: true, wohnungId: true }, orderBy: [{ begonnenAm: "desc" }, { id: "asc" }], take: 1 },
} as const satisfies Prisma.MietverhaeltnisSelect;
type MvZeile = Prisma.MietverhaeltnisGetPayload<{ select: typeof MV_AUSWAHL }>;

/** Was die offene Seite festlegt; Einheit und Mietverhältnis brauchen dafür keine Abfrage, die übrigen eine über ihre Id. */
type Hier = LeistenAngaben["hier"] & { wo: Prisma.WohnungWhereInput };
const amMietverhaeltnis = (x: { mietverhaeltnisId: string } | null): Hier | null => x && { wo: { mietverhaeltnisse: { some: { id: x.mietverhaeltnisId } } }, mietverhaeltnisId: x.mietverhaeltnisId };
const NUR_MV = { mietverhaeltnisId: true } as const;
const HIER: Record<LeistenSeite, (id: string) => Promise<Hier | null>> = {
  wohnungen: async (id) => ({ wo: { id } }),
  mietverhaeltnisse: async (id) => amMietverhaeltnis({ mietverhaeltnisId: id }),
  mietvertraege: async (id) => amMietverhaeltnis(await db.mietvertragsentwurf.findUnique({ where: { id }, select: NUR_MV })),
  aufhebungsvertraege: async (id) => amMietverhaeltnis(await db.aufhebungsvertrag.findUnique({ where: { id }, select: NUR_MV })),
  uebergaben: async (id) => amMietverhaeltnis(await db.uebergabeprotokoll.findUnique({ where: { id }, select: NUR_MV })),
  neuvermietungen: async (id) => {
    const n = await db.neuvermietung.findUnique({ where: { id }, select: { wohnungId: true, mietverhaeltnisId: true, abgeschlossenAm: true } });
    return n && { wo: { id: n.wohnungId }, mietverhaeltnisId: n.mietverhaeltnisId, neuvermietung: { id, offen: n.abgeschlossenAm === null } };
  },
  interessenten: async (id) => {
    const i = await db.interessent.findUnique({
      where: { id },
      select: { wohnungId: true, mietverhaeltnisId: true, personen: { select: { vorname: true, name: true }, orderBy: { reihenfolge: "asc" } }, neuvermietung: { select: { id: true, abgeschlossenAm: true } } },
    });
    return i && { wo: { id: i.wohnungId }, mietverhaeltnisId: i.mietverhaeltnisId, neuvermietung: i.neuvermietung && { id: i.neuvermietung.id, offen: i.neuvermietung.abgeschlossenAm === null }, interessent: { id, name: interessentName(i.personen) } };
  },
};

/** Welchen Vertrag die Leiste öffnet: den offenen, sonst den geltenden, sonst den zuletzt erzeugten, sonst den neuesten Entwurf. */
function vertragVon(mv: MvZeile, bearbeiten: boolean, offeneId: string | null): LeistenMietverhaeltnis["vertrag"] {
  const entwuerfe = bearbeiten ? mv.mietvertragsentwuerfe : mv.mietvertragsentwuerfe.filter((e) => e.status === "ERZEUGT");
  if (entwuerfe.length === 0) return mv.vertragsunterschriften.length > 0 || mv._count.dokumente > 0 ? "reiter" : null;
  if (!bearbeiten) return "reiter";
  const offen = entwuerfe.find((e) => e.id === offeneId);
  if (offen) return { id: offen.id };
  const geltend = geltenderVertrag(mv.vertragsunterschriften);
  if (geltend) return geltend.mietvertragsentwurfId ? { id: geltend.mietvertragsentwurfId } : "reiter";
  return { id: (entwuerfe.find((e) => e.status === "ERZEUGT") ?? entwuerfe[0]).id };
}

/** Angaben der Leiste für eine Seite (`/mietverhaeltnisse/<id>` usw.); 404 außerhalb des Bereichs. */
export async function holeEinheitLeiste(akteur: Akteur, seite: LeistenSeite, id: string): Promise<LeistenAngaben> {
  verlangeLesen(akteur);
  // Vertragsseiten öffnen nur Bearbeiter; wer sie nicht öffnen darf, erfährt hier auch nicht, wohin sie gehören.
  if ((seite === "mietvertraege" || seite === "aufhebungsvertraege") && !darfSchreiben(akteur)) throw new NichtGefundenFehler(UNBEKANNT);
  const hier = await HIER[seite](id);
  const w =
    hier &&
    (await db.wohnung.findFirst({
      where: hier.wo,
      select: {
        id: true,
        art: true,
        bezeichnung: true,
        wohnobjekt: { select: { id: true, name: true, status: true } },
        mietverhaeltnisse: { select: MV_AUSWAHL },
        selbstnutzungen: { select: { beginn: true, ende: true } },
        neuvermietungen: { where: { abgeschlossenAm: null }, select: { id: true } },
      },
    }));
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnungId: w.id }, "lesen", UNBEKANNT);
  const bearbeiten = akteur.art === "sitzung" && (await rechteAmOrt(akteur, { wohnungId: w.id })).schreiben;
  return {
    einheit: { id: w.id, bezeichnung: w.bezeichnung, art: w.art },
    objekt: { id: w.wohnobjekt.id, name: w.wohnobjekt.name },
    bestand: w.wohnobjekt.status === "BESTAND",
    bearbeiten,
    mietverhaeltnisse: w.mietverhaeltnisse.map((m) => ({
      id: m.id,
      beginn: m.beginn,
      ende: m.ende,
      mieter: m.mieter.map((x) => x.name),
      vertrag: vertragVon(m, bearbeiten, seite === "mietvertraege" ? id : null),
      herkunft: m.neuvermietungen.find((n) => n.wohnungId === w.id) ?? null,
    })),
    selbstnutzungen: w.selbstnutzungen,
    offeneNeuvermietung: w.neuvermietungen[0] ?? null,
    hier: { mietverhaeltnisId: hier.mietverhaeltnisId, neuvermietung: hier.neuvermietung, interessent: hier.interessent },
  };
}
