// Daten für die Schritte der Neuvermietung (Paket „gefuehrt“, Regeln in src/lib/neuvermietung/weg.ts): von der Seite der Neuvermietung, des
// Interessenten oder des Mietverhältnisses aus. Nur lesen, ab VIEWER, mit fester Feldauswahl; gespeichert wird nichts.
//
// Rechte wie auf den Seiten: Vertragsbedingungen, Angaben zur Prüfung (Amt), Entwürfe des Mietvertrags und fehlende Vertragsangaben bekommt nur, wer hier
// in der Web-Oberfläche ändern darf. Andere sehen den Stand ohne Aktionen; der Schritt zum Amt fehlt ihnen ganz.

import type { Prisma } from "@/generated/prisma/client";
import { heute, leseDatum } from "@/lib/datum";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { interessentName, phaseErlaubt } from "@/lib/interessenten/regeln";
import { leseBedingungen } from "@/lib/mietvertrag/bedingungen";
import { leseSchluesselliste } from "@/lib/schluessel";
import { vertragsWeg } from "@/lib/neuvermietung/vertragsweg";
import { neuvermietungsWeg, type Weg, type WegDaten, type WegPerson, type WegSeite } from "@/lib/neuvermietung/weg";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { geltendeEingaben, ladeLinks, zahltAmt } from "@/server/interessenten/laden";
import { vermieterVollstaendig } from "@/server/interessenten/vermieter";
import { FREIES_MIETVERTRAGS_DOKUMENT } from "@/server/mietvertrag/unterschrift-stand";
import { ANGEBOT } from "@/server/neuvermietung/angebot";
import { ladeBelegungsHinweis } from "@/server/neuvermietung/belegung";
import { OFFENER_INTERESSENT } from "./interessenten-filter";
import { fehlendeVertragsangaben } from "./mietvertraege";
import { vertragsbedingungenStand } from "./vertragsbedingungen";

const UNBEKANNT = "Diese Seite gibt es nicht.";

const NV_AUSWAHL = {
  id: true,
  wohnungId: true,
  abgeschlossenAm: true,
  mietverhaeltnisId: true,
  vertragsbedingungen: true,
  ...ANGEBOT,
  wohnung: { select: { id: true, art: true, schluessel: true, expose: { select: { beschreibung: true } }, _count: { select: { dokumente: { where: { kategorie: "FOTO" } } } } } },
} satisfies Prisma.NeuvermietungSelect;

const PERSON_AUSWAHL = {
  id: true,
  version: true,
  stand: true,
  angabenNeuAm: true,
  geprueftAm: true,
  mietverhaeltnisId: true,
  personen: { select: { vorname: true, name: true }, orderBy: { reihenfolge: "asc" } },
} satisfies Prisma.InteressentSelect;
type PersonZeile = Prisma.InteressentGetPayload<{ select: typeof PERSON_AUSWAHL }>;

const RANG: Partial<Record<InteressentStand, number>> = { AUSGEWAEHLT: 2, WILL_ANMIETEN: 1 };

/** Um wen es an der Neuvermietung geht: die einzige offene Person, sonst die einzige, die am weitesten ist (ab „will anmieten“); sonst niemand. */
function werKommtInfrage(offene: readonly PersonZeile[]): PersonZeile | null {
  if (offene.length === 1) return offene[0];
  const spitze = Math.max(0, ...offene.map((p) => RANG[p.stand] ?? 0));
  const vorn = spitze > 0 ? offene.filter((p) => RANG[p.stand] === spitze) : [];
  return vorn.length === 1 ? vorn[0] : null;
}

async function ladePerson(p: PersonZeile, bearbeiten: boolean): Promise<WegPerson> {
  const links = (await ladeLinks(db, p.id, p.stand)).filter((l) => l.phase !== "BESICHTIGUNG");
  let amt: WegPerson["amt"] = null;
  if (bearbeiten) {
    const zahlt = phaseErlaubt("ANMIETUNG", p.stand) && (await zahltAmt(db, p.id, p.stand));
    amt = {
      zahlt,
      schreiben: zahlt && (await db.interessentSchreiben.count({ where: { interessentId: p.id } })) > 0,
      bescheid: zahlt && (await db.interessentUnterlage.count({ where: { interessentId: p.id, art: "KOSTENUEBERNAHME" } })) > 0,
    };
  }
  return {
    id: p.id,
    name: interessentName(p.personen),
    version: p.version,
    stand: p.stand,
    links: {
      jemals: links.length > 0,
      gueltig: links.some((l) => l.gueltig),
      eingegangen: geltendeEingaben(links).length > 0,
      ungeprueft: p.angabenNeuAm !== null && (p.geprueftAm === null || p.geprueftAm.getTime() < p.angabenNeuAm.getTime()),
    },
    amt,
  };
}

async function ladeMietverhaeltnis(akteur: Akteur, id: string, bearbeiten: boolean, stellplatz: boolean): Promise<WegDaten["mietverhaeltnis"]> {
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id },
    select: {
      id: true,
      beginn: true,
      ende: true,
      mietvertragsentwuerfe: { select: { id: true, status: true, erzeugtAm: true, unterschriftErinnerungAus: true, dokumentId: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] },
      vertragsunterschriften: { where: { art: "VERTRAG" }, select: { id: true, art: true, mietvertragsentwurfId: true, dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true, unterschriebenAm: true, erstelltAm: true } },
      uebergabeprotokolle: { where: { art: "EINZUG" }, select: { id: true, status: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] },
      _count: { select: { dokumente: { where: FREIES_MIETVERTRAGS_DOKUMENT } } },
    },
  });
  if (!mv) return null;
  const entwuerfe = mv.mietvertragsentwuerfe.filter((e) => bearbeiten || e.status === "ERZEUGT");
  const dokumente = entwuerfe.flatMap((e) => (e.dokumentId ? [e.dokumentId] : []));
  const gesendet = new Set((await db.ausgehenderAnhang.findMany({ where: { dokumentId: { in: dokumente }, mail: { status: "GESENDET" } }, select: { dokumentId: true } })).map((a) => a.dokumentId));
  const vertrag = vertragsWeg({
    entwuerfe: entwuerfe.map((e) => ({ id: e.id, status: e.status, erzeugtAm: e.erzeugtAm, erinnerungAus: e.unterschriftErinnerungAus, gesendet: gesendet.has(e.dokumentId) })),
    unterschriften: mv.vertragsunterschriften,
    dokumentVorhanden: mv._count.dokumente > 0,
  });
  const protokoll = mv.uebergabeprotokolle.find((p) => p.status === "ABGESCHLOSSEN") ?? mv.uebergabeprotokolle[0];
  return {
    id: mv.id,
    beginn: mv.beginn,
    ende: mv.ende,
    vertrag,
    luecken: bearbeiten && !stellplatz && (vertrag.stand === "fehlt" || vertrag.stand === "entwurf") ? await fehlendeVertragsangaben(akteur, mv.id) : [],
    protokoll: protokoll ? { id: protokoll.id, abgeschlossen: protokoll.status === "ABGESCHLOSSEN" } : null,
  };
}

/** Schritte für eine Seite; null, wenn es nichts (mehr) zu führen gibt oder das Mietverhältnis nicht aus einer Neuvermietung entstand. 404 außerhalb des Bereichs. */
export async function holeNeuvermietungsWeg(akteur: Akteur, seite: WegSeite, id: string): Promise<Weg | null> {
  verlangeLesen(akteur);
  if (seite === "mietverhaeltnis") await verlangeOrt(akteur, { mietverhaeltnisId: id }, "lesen", UNBEKANNT);
  const hier = seite === "interessent" ? await db.interessent.findUnique({ where: { id }, select: { ...PERSON_AUSWAHL, wohnungId: true, neuvermietungId: true } }) : null;
  if (seite === "interessent") {
    if (!hier) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, { wohnungId: hier.wohnungId }, "lesen", UNBEKANNT);
    if (!hier.neuvermietungId) return null;
  }
  const n = await db.neuvermietung.findFirst({
    where: seite === "mietverhaeltnis" ? { mietverhaeltnisId: id, abschluss: "VERMIETET" } : { id: hier?.neuvermietungId ?? id },
    select: NV_AUSWAHL,
    orderBy: [{ begonnenAm: "desc" }, { id: "asc" }],
  });
  if (!n) {
    if (seite === "mietverhaeltnis") return null;
    throw new NichtGefundenFehler(UNBEKANNT);
  }
  await verlangeOrt(akteur, { wohnungId: n.wohnungId }, "lesen", UNBEKANNT);
  const bearbeiten = akteur.art === "sitzung" && (await rechteAmOrt(akteur, { wohnungId: n.wohnungId })).schreiben;
  const offen = n.abgeschlossenAm === null;
  // Am Interessenten zählt sein eigenes Mietverhältnis: Wer in einer vermieteten Runde nicht zum Zug kam, hat keinen Weg.
  const mvId = seite === "interessent" ? (hier!.mietverhaeltnisId ?? null) : n.mietverhaeltnisId;
  if (!offen && !mvId) return null;

  const stellplatz = n.wohnung.art === "STELLPLATZ";
  const offene = offen ? await db.interessent.findMany({ where: { neuvermietungId: n.id, ...OFFENER_INTERESSENT }, select: PERSON_AUSWAHL, orderBy: { id: "asc" } }) : [];
  const vertragVonHand = offen && (seite === "interessent" ? hier!.stand === "VERTRAG" && !mvId : (await db.interessent.count({ where: { neuvermietungId: n.id, stand: "VERTRAG" } })) > 0);
  const wer = hier ?? (vertragVonHand ? null : werKommtInfrage(offene));
  const stand = bearbeiten && offen && !stellplatz ? await vertragsbedingungenStand(akteur, n.id) : null;
  const gespeichert = leseBedingungen(n.vertragsbedingungen);
  return neuvermietungsWeg({
    seite,
    heute: heute(),
    bearbeiten,
    einheit: { id: n.wohnung.id, stellplatz, schluesselGepflegt: leseSchluesselliste(n.wohnung.schluessel).length > 0 },
    neuvermietung: {
      id: n.id,
      offen,
      angebot: n,
      exposeVorhanden: n.wohnung._count.dokumente > 0 || !!n.wohnung.expose?.beschreibung,
      // Wer nicht ändern darf, erfährt hier nicht, was an den Eigentümern fehlt.
      vermieterVollstaendig: !bearbeiten || !offen || vermieterVollstaendig(await vermieterDerEinheit(db, n.wohnungId)),
    },
    interessenten: offene.length,
    person: wer && (await ladePerson(wer, bearbeiten)),
    vertragVonHand,
    bedingungen: { gespeichert: gespeichert !== null, luecken: stand?.luecken ?? [] },
    belegung: offen ? await ladeBelegungsHinweis(db, n.wohnungId, leseDatum(gespeichert?.mietzeit.beginn ?? "") ?? n.freiAb) : null,
    mietverhaeltnis: mvId ? await ladeMietverhaeltnis(akteur, mvId, bearbeiten, stellplatz) : null,
  });
}
