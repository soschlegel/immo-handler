// „Als Nächstes“ auf der Startseite und das Übrige unter „Was steht an“ (Paket „startseite“). Nur lesen, nur Sichtbares: Die Punkte liefern dieselben
// Anlässe wie die Hinweise (`ANLASS_REGISTRY`, mit den Schaltern der Person), hier live gerechnet und nicht gespeichert – was eben bezahlt oder erledigt
// wurde, ist sofort weg. Dazu kommt, wofür es keinen Hinweis gibt: Aufgaben der nächsten 7 Tage und dringende ohne Termin, offene Kontoumsätze (nur
// eigene, nur für Personen, die bearbeiten dürfen). E-Mails ohne Ort stehen nur unter „Was steht an“ (Paket „feinschliff“). Reihenfolge und Bündel:
// `src/lib/als-naechstes/`.
//
// Ohne Doppel gilt wie bei den Hinweisen `ohneDoppelteAufgaben` (AGENTS.md „Frist und Aufgabe zum selben Anlass“).

import type { Prisma } from "@/generated/prisma/client";
import { alsNaechstes, aufgabenBis, buendle, ordne, stufeVon, type NaechstesZeile, type Punkt, type Quelle, type ZusatzQuelle } from "@/lib/als-naechstes/dringlichkeit";
import { buendelTitel, emailsTitel, hinweisAnker, listenBuendelText, listenBuendelTitel, QUELLEN_TEXT, umsaetzeTitel, wann, ZIEL_ALLE } from "@/lib/als-naechstes/texte";
import type { AufgabenStatus } from "@/lib/aufgaben";
import { heute as heuteBerechnen } from "@/lib/datum";
import { istEreignis } from "@/lib/erinnerungen/anlaesse";
import { leseEinstellungen } from "@/lib/erinnerungen/einstellungen";
import { euroText } from "@/lib/geld";
import { verjaehrungNachRueckgabe } from "@/lib/kaution/regeln";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";
import { BESTAND_AN_WOHNUNG, BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, darfAmOrt, ladeSicht, objektOderWohnungBedingung, undBereich, type Sicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ANLASS_REGISTRY } from "@/server/erinnerungen/anlaesse";
import { beschreibe } from "@/server/erinnerungen/anzeige";
import { doppelteAnlaesse, ohneDoppelteAufgaben } from "@/server/erinnerungen/doppelte";
import type { Fund } from "@/server/erinnerungen/typen";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { neuesteEmails } from "./emails";
import { GRUPPEN, listeHinweiseMitBezug, type ErinnerungsAnzeige, type ErinnerungsGruppe } from "./erinnerungen";
import { zaehleKontoVorschlaege } from "./kontoabgleich-pruefliste";
import { entscheidbareVertraege, type EntscheidbarerVertrag } from "./vertrag-entscheidung";

/** Aufgabe, die sich an Ort und Stelle erledigen lässt; fehlt, wenn die Person dort nicht bearbeiten darf. */
export interface ErledigbareAufgabe {
  id: string;
  version: number;
  status: AufgabenStatus;
  titel: string;
}

export interface NaechstesAnzeige {
  schluessel: string;
  quelle: Quelle;
  titel: string;
  text: string;
  ziel: string;
  knopf: string;
  wann: ReturnType<typeof wann>;
  aufgabe: ErledigbareAufgabe | null;
  /** Paket „weiterlaufen“: Vertrag, zu dem „Diesmal nicht kündigen“ geht */
  vertrag: EntscheidbarerVertrag | null;
}

interface PunktMitDaten extends Punkt {
  fund?: Fund;
  anzahl?: number;
}

/** Sprung zum Eintrag statt nur zu seiner Liste; `ZielMarkierung` (src/components/ui/ziel-markierung.tsx) hebt ihn hervor. */
const ANKER: Record<string, string> = { aufgabe: "aufgabe", "aufgabe-bald": "aufgabe", vertrag: "vertrag", zinsbindung: "darlehen" };
const zumEintrag = (ziel: string, quelle: string, bezugId: string | null) => (bezugId && ANKER[quelle] ? `${ziel.replace(/#.*$/, "")}#${ANKER[quelle]}-${bezugId}` : ziel);

/** Aufgaben ohne Hinweis: in den nächsten 7 Tagen fällig oder dringend ohne Termin. */
async function baldigeAufgaben(sicht: Sicht, heute: Date): Promise<Fund[]> {
  const liste = await db.aufgabe.findMany({
    where: undBereich<Prisma.AufgabeWhereInput>(
      { AND: [BESTAND_OBJEKT_ODER_WOHNUNG, { status: { not: "ERLEDIGT" } }, { OR: [{ faelligAm: { gt: heute, lte: aufgabenBis(heute) } }, { faelligAm: null, prioritaet: "DRINGEND" }] }] },
      objektOderWohnungBedingung(sicht),
    ),
    select: { id: true, faelligAm: true },
  });
  // `datum` ist hier nur der Vergleichswert der Doppel-Regel; ohne Termin gibt es kein Gegenstück.
  return liste.map((a) => ({ anlass: "aufgabe", schluessel: `aufgabe-bald:${a.id}`, bezugId: a.id, datum: a.faelligAm ?? new Date(0) }));
}

function punktAus(f: Fund, aufgaben: ReadonlyMap<string, { faelligAm: Date | null; prioritaet: string; einzugSchritt: string | null }>, heute: Date): PunktMitDaten {
  const p = { schluessel: f.schluessel, bezugId: f.bezugId ?? null, fund: f };
  if (f.anlass === "aufgabe") {
    const a = f.bezugId ? aufgaben.get(f.bezugId) : undefined;
    const termin = a?.faelligAm ?? null;
    return { ...p, quelle: termin && termin <= heute ? "aufgabe" : "aufgabe-bald", termin, dringend: a?.prioritaet === "DRINGEND", rechtsfrist: a?.einzugSchritt === WGB_SCHRITT };
  }
  return { ...p, quelle: f.anlass as Quelle, termin: f.anlass === "kaution-abrechnen" ? verjaehrungNachRueckgabe(f.datum) : f.datum };
}

const ladeAufgabenRang = async (funde: readonly Fund[]) => {
  const ids = funde.flatMap((f) => (f.anlass === "aufgabe" && f.bezugId ? [f.bezugId] : []));
  const liste = ids.length ? await db.aufgabe.findMany({ where: { id: { in: ids } }, select: { id: true, faelligAm: true, prioritaet: true, einzugSchritt: true } }) : [];
  return new Map(liste.map((a) => [a.id, a]));
};

/** Sammelpunkte; E-Mails ohne Ort nur für „Was steht an“. */
async function sammelpunkte(akteur: Akteur, mitEmails: boolean): Promise<PunktMitDaten[]> {
  if (!darfSchreiben(akteur)) return [];
  const [umsaetze, emails] = await Promise.all([zaehleKontoVorschlaege(akteur), mitEmails ? neuesteEmails(akteur, 0).then((e) => e.nichtZugeordnet) : 0]);
  const punkt = (quelle: ZusatzQuelle, anzahl: number): PunktMitDaten[] => (anzahl > 0 ? [{ schluessel: quelle, quelle, bezugId: null, termin: null, anzahl }] : []);
  return [...punkt("kontoumsaetze", umsaetze), ...punkt("emails", emails)];
}

/** Aufgaben der angezeigten Zeilen mit Ort und – je nach Recht am Ort – der Möglichkeit, sie zu erledigen. */
async function ladeAufgaben(akteur: Akteur, sicht: Sicht, ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, { titel: string; ort: string; ziel: string; erledigen: ErledigbareAufgabe | null }>();
  const liste = await db.aufgabe.findMany({
    where: undBereich<Prisma.AufgabeWhereInput>({ id: { in: [...ids] } }, objektOderWohnungBedingung(sicht)),
    select: { id: true, version: true, status: true, titel: true, wohnobjektId: true, wohnungId: true, wohnobjekt: { select: { name: true } }, wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } } },
  });
  // Rechte je Ort einmal prüfen; uneingeschränkt ohne Abfrage.
  const rechte = new Map<string, Promise<boolean>>();
  const darf = (a: { wohnobjektId: string | null; wohnungId: string | null }) => {
    const ort = a.wohnungId ?? a.wohnobjektId!;
    if (!rechte.has(ort)) rechte.set(ort, darfSchreiben(akteur) ? darfAmOrt(akteur, a.wohnungId ? { wohnungId: a.wohnungId } : { wohnobjektId: a.wohnobjektId }, "aendern") : Promise.resolve(false));
    return rechte.get(ort)!;
  };
  const eintraege = await Promise.all(
    liste.map(async (a) => {
      const ort = a.wohnung ? `${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}` : (a.wohnobjekt?.name ?? "");
      const ziel = a.wohnungId ? einheitAbschnittHref(a.wohnungId, "aufgaben") : objektAbschnittHref(a.wohnobjektId!, "aufgaben");
      const erledigen = a.status !== "ERLEDIGT" && (await darf(a)) ? { id: a.id, version: a.version, status: a.status, titel: a.titel } : null;
      return [a.id, { titel: a.titel, ort, ziel, erledigen }] as const;
    }),
  );
  return new Map(eintraege);
}

const istAufgabe = (p: PunktMitDaten) => p.fund?.anlass === "aufgabe";
/** So viele Namen nennt ein Bündel. */
const NAMEN = 3;

/** Mieter der ersten Mietverhältnisse eines Bündels. */
async function ladeNamen(sicht: Sicht, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const mvs = await db.mietverhaeltnis.findMany({ where: undBereich({ id: { in: [...ids] }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)), select: { id: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } });
  return new Map(mvs.flatMap((m) => (m.mieter[0] ? [[m.id, m.mieter[0].name] as const] : [])));
}

/** Texte, Ziele und Knöpfe zu den Zeilen; nur für das Angezeigte wird nachgeladen. */
async function zeigeAn(akteur: Akteur, sicht: Sicht, zeilen: readonly NaechstesZeile<PunktMitDaten>[], heute: Date): Promise<NaechstesAnzeige[]> {
  // Von gebündelten Aufgaben steht die dringendste mit „Erledigt“ da, die übrigen als Zahl; danach rückt die nächste nach.
  const einzeln = zeilen.flatMap((z) => (z.art === "einzeln" ? [z.punkt] : istAufgabe(z.punkte[0]) ? [z.punkte[0]] : []));
  const mieter = zeilen.flatMap((z) => (z.art === "buendel" && z.quelle === "rueckstand" ? z.punkte.slice(0, NAMEN).flatMap((p) => p.bezugId ?? []) : []));
  const [texte, aufgaben, entwuerfe, namen, vertraege] = await Promise.all([
    beschreibe(
      akteur,
      einzeln.flatMap((p) => (p.fund && p.fund.anlass !== "aufgabe" ? [{ id: p.schluessel, anlass: p.fund.anlass, bezugId: p.bezugId, datum: p.fund.datum, daten: p.fund.daten }] : [])),
    ),
    ladeAufgaben(akteur, sicht, einzeln.flatMap((p) => (p.fund?.anlass === "aufgabe" && p.bezugId ? [p.bezugId] : []))),
    ladeEntwuerfe(sicht, einzeln),
    ladeNamen(sicht, mieter),
    entscheidbareVertraege(akteur, einzeln.flatMap((p) => (p.quelle === "vertrag" && p.bezugId ? [p.bezugId] : []))),
  ]);
  const aus: NaechstesAnzeige[] = [];
  for (const z of zeilen) {
    if (z.art === "buendel") {
      const erster = z.punkte[0];
      const gemeinsam = { schluessel: `buendel:${erster.schluessel}`, quelle: z.quelle, wann: wann(erster, heute), ziel: QUELLEN_TEXT[z.quelle].liste ?? `${ZIEL_ALLE}#${hinweisAnker(erster.schluessel)}`, vertrag: null };
      const a = istAufgabe(erster) ? aufgaben.get(erster.bezugId!) : undefined;
      if (a) {
        aus.push({ ...gemeinsam, titel: a.titel, text: `${a.ort} · dazu ${buendelTitel(z.quelle, z.punkte.length - 1, true)}`, knopf: "Aufgaben öffnen", aufgabe: a.erledigen });
        continue;
      }
      const offenCent = z.punkte.reduce((summe, p) => summe + ((p.fund?.daten as { offenCent?: number } | undefined)?.offenCent ?? 0), 0);
      const wer = z.quelle !== "rueckstand" ? [] : z.punkte.slice(0, NAMEN).flatMap((p) => namen.get(p.bezugId ?? "") ?? []);
      const teile = [
        offenCent > 0 && `zusammen ${euroText(offenCent)} offen`,
        wer.length > 0 && `${wer.join(", ")}${z.punkte.length > wer.length ? " …" : ""}`,
        z.quelle === "nebenkosten" && "danach in der Regel keine Nachforderung mehr (§ 556 Abs. 3 BGB)",
      ];
      aus.push({ ...gemeinsam, titel: buendelTitel(z.quelle, z.punkte.length, z.weitere), text: teile.filter(Boolean).join(" · "), knopf: "Liste öffnen", aufgabe: null });
      continue;
    }
    const p = z.punkt;
    const gemeinsam = { schluessel: p.schluessel, quelle: p.quelle, knopf: QUELLEN_TEXT[p.quelle].knopf, wann: wann(p, heute), aufgabe: null, vertrag: p.quelle === "vertrag" ? (vertraege.get(p.bezugId ?? "") ?? null) : null };
    if (p.quelle === "kontoumsaetze") aus.push({ ...gemeinsam, titel: umsaetzeTitel(p.anzahl!), text: "aus dem Kontoabgleich", ziel: "/kontoabgleich" });
    else if (p.quelle === "emails") aus.push({ ...gemeinsam, titel: emailsTitel(p.anzahl!), text: "noch keinem Objekt zugeordnet", ziel: "/postfach?nicht=1" });
    else if (p.fund?.anlass === "aufgabe") {
      const a = aufgaben.get(p.bezugId!);
      if (a) aus.push({ ...gemeinsam, titel: a.titel, text: a.ort, ziel: zumEintrag(a.ziel, p.quelle, p.bezugId), aufgabe: a.erledigen });
    } else {
      const t = texte.get(p.schluessel);
      if (!t) continue;
      const entwurf = p.quelle === "nebenkosten" ? entwuerfe.get(`${p.bezugId}:${(p.fund?.daten as { jahr: number }).jahr}`) : undefined;
      const knopf = p.quelle === "nebenkosten" && !entwurf ? "Zur Abrechnung" : gemeinsam.knopf;
      aus.push({ ...gemeinsam, ...t, knopf, ziel: entwurf ? `/abrechnungen/${entwurf}/nebenkosten` : zumEintrag(t.ziel, p.quelle, p.bezugId) });
    }
  }
  return aus;
}

/** Vorhandene Entwürfe zu angezeigten Abrechnungsfristen: Der Knopf öffnet dann gleich die Abrechnung. */
async function ladeEntwuerfe(sicht: Sicht, punkte: readonly PunktMitDaten[]): Promise<Map<string, string>> {
  const fristen = punkte.filter((p) => p.quelle === "nebenkosten" && p.bezugId);
  if (fristen.length === 0) return new Map();
  const liste = await db.abrechnung.findMany({
    where: undBereich<Prisma.AbrechnungWhereInput>({ art: "NEBENKOSTEN", status: "ENTWURF", mietverhaeltnisId: { in: fristen.map((p) => p.bezugId!) }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)),
    select: { id: true, jahr: true, mietverhaeltnisId: true },
    orderBy: { id: "asc" },
  });
  return new Map(liste.map((a) => [`${a.mietverhaeltnisId}:${a.jahr}`, a.id]));
}

export interface AlsNaechstesOptionen {
  /** Quellen, die die aufrufende Seite nicht zeigt (Ansicht je Person) */
  ohne?: (quelle: Quelle) => boolean;
}

/**
 * Die dringendsten Punkte der Person. `gezeigt` nennt je Quelle die Bezüge, die oben stehen (einzeln oder im Bündel) – die Karten darunter lassen sie weg;
 * `umsaetze` zählt offene Kontoumsätze, wenn sie unter den fünf keinen Platz hatten (eine Zeile darunter, sonst fielen sie nie auf);
 * `ohneAnlaesse` sind Aufgaben, deren Anlass schon als Frist dasteht (Filter der Aufgabenliste).
 */
export async function ladeAlsNaechstes(akteur: Akteur, { ohne = () => false }: AlsNaechstesOptionen = {}) {
  verlangeLesen(akteur);
  const jetzt = new Date();
  const heute = heuteBerechnen(jetzt);
  const [sicht, person] = await Promise.all([ladeSicht(akteur), db.user.findUnique({ where: { id: akteur.nutzer.id }, select: { erinnerungsEinstellungen: true } })]);
  const einstellungen = leseEinstellungen(person?.erinnerungsEinstellungen);
  // Nur die Konten im Bereich der Person, einmal für alle Anlässe.
  const mietkonten = db.mietverhaeltnis
    .findMany({ where: undBereich({ ...BESTAND_AN_WOHNUNG, beginn: { lte: heute } }, anWohnungBedingung(sicht)), select: { id: true } })
    .then((mvs) => ladeMietkonten(mvs.map((m) => m.id), { stichtag: heute }));
  const kontext = { akteur, sicht, heute, jetzt, einstellungen, lauf: { mietkonten } };
  const anlaesse = ANLASS_REGISTRY.filter((r) => einstellungen.anlaesse[r.schalter] && r.definition.anlaesse.some((a) => !ohne(a as Quelle)));
  const [gefunden, bald, sammel] = await Promise.all([
    Promise.all(anlaesse.map((r) => r.definition.finde(kontext))),
    einstellungen.anlaesse.aufgaben ? baldigeAufgaben(sicht, heute) : [],
    sammelpunkte(akteur, false),
    mietkonten, // auch ohne Abnehmer abwarten, damit ein Fehler nicht unbehandelt bleibt
  ]);
  const funde = await ohneDoppelteAufgaben([...gefunden.flatMap((g) => g.funde), ...bald].filter((f) => !ohne(f.anlass as Quelle)));
  const rang = await ladeAufgabenRang(funde);
  const { zeilen, gesamt } = alsNaechstes([...funde.map((f) => punktAus(f, rang, heute)), ...sammel.filter((p) => !ohne(p.quelle))], heute);
  const gezeigt = new Map<string, Set<string>>();
  for (const z of zeilen) {
    for (const p of z.art === "einzeln" ? [z.punkt] : z.punkte) {
      const q = p.fund?.anlass ?? p.quelle;
      if (p.bezugId) gezeigt.set(q, (gezeigt.get(q) ?? new Set()).add(p.bezugId));
    }
  }
  return { zeilen: await zeigeAn(akteur, sicht, zeilen, heute), gesamt, gezeigt, umsaetze: zeilen.some((z) => z.art === "einzeln" && z.punkt.quelle === "kontoumsaetze") ? 0 : (sammel.find((p) => p.quelle === "kontoumsaetze")?.anzahl ?? 0), ohneAnlaesse: doppelteAnlaesse(funde) };
}

export type AlsNaechstes = Awaited<ReturnType<typeof ladeAlsNaechstes>>;

export type HinweisMitAufgabe = ErinnerungsAnzeige & { anker: string; aufgabe: ErledigbareAufgabe | null; vertrag: EntscheidbarerVertrag | null };

/** Eine Zeile der Liste: ein Hinweis oder mehrere gleichartige, die aufklappen (Paket „feinschliff“) */
export type HinweisListenZeile = { art: "einzeln"; hinweis: HinweisMitAufgabe } | { art: "buendel"; schluessel: string; anlass: string; titel: string; text: string; hinweise: HinweisMitAufgabe[] };

export interface WasStehtAn {
  /** alle Hinweise einzeln */
  hinweise: HinweisMitAufgabe[];
  /** dieselben je Gruppe, Gleichartiges zusammengefasst; leere Gruppen fehlen */
  gruppen: { gruppe: ErinnerungsGruppe; anzahl: number; zeilen: HinweisListenZeile[] }[];
  ausserdem: NaechstesAnzeige[];
}

/** Hinweise einer Gruppe mit der Bündel-Regel von „Als Nächstes“; Ereignisse (Wochenübersicht, ausgeglichen) bleiben einzeln. */
function fasseZusammen(liste: readonly { hinweis: HinweisMitAufgabe; punkt: PunktMitDaten | null }[], heute: Date): HinweisListenZeile[] {
  const von = new Map(liste.flatMap((x) => (x.punkt ? [[x.punkt, x.hinweis] as const] : [])));
  const zeilen = new Map(buendle([...von.keys()], heute).map((z) => [z.art === "einzeln" ? z.punkt : z.punkte[0], z]));
  return liste.flatMap(({ hinweis, punkt }): HinweisListenZeile[] => {
    if (!punkt) return [{ art: "einzeln", hinweis }];
    const z = zeilen.get(punkt);
    if (!z) return [];
    if (z.art === "einzeln") return [{ art: "einzeln", hinweis }];
    return [{ art: "buendel", schluessel: `${hinweis.gruppe}:${stufeVon(punkt, heute)}:${z.quelle}`, anlass: hinweis.anlass, titel: listenBuendelTitel(z.quelle, z.punkte), text: listenBuendelText(z.quelle, z.punkte), hinweise: z.punkte.map((p) => von.get(p)!) }];
  });
}

/** „Was steht an“: die gespeicherten Hinweise der Person (Aufgaben mit „Erledigt“) und darunter, was ohne Hinweis offen ist. */
export async function ladeWasStehtAn(akteur: Akteur): Promise<WasStehtAn> {
  verlangeLesen(akteur);
  const heute = heuteBerechnen();
  const [sicht, liste] = await Promise.all([ladeSicht(akteur), listeHinweiseMitBezug(akteur)]);
  // Nur für die Doppel-Regel: Eine Aufgabe zu einer Frist, die hier schon steht, kommt nicht noch einmal.
  const fristen = liste.flatMap((h): Fund[] =>
    h.bezugId && (h.anlass === "nebenkosten" || h.anlass === "kaution-abrechnen") ? [{ anlass: h.anlass, schluessel: h.id, bezugId: h.bezugId, datum: new Date(`${h.datum}T00:00:00Z`) }] : [],
  );
  const [aufgaben, bald, sammel, vertraege] = await Promise.all([
    ladeAufgaben(akteur, sicht, liste.flatMap((h) => (h.anlass === "aufgabe" && h.bezugId ? [h.bezugId] : []))),
    baldigeAufgaben(sicht, heute),
    sammelpunkte(akteur, true),
    entscheidbareVertraege(akteur, liste.flatMap((h) => (h.anlass === "vertrag" && h.bezugId ? [h.bezugId] : []))),
  ]);
  const schon = new Set(liste.map((h) => h.bezugId));
  const zusatz = (await ohneDoppelteAufgaben([...fristen, ...bald])).filter((f) => f.anlass === "aufgabe" && !schon.has(f.bezugId ?? null));
  const alsFund = (h: (typeof liste)[number]): Fund => ({ anlass: h.anlass as Fund["anlass"], schluessel: h.schluessel, bezugId: h.bezugId ?? undefined, datum: new Date(`${h.datum}T00:00:00Z`) });
  const rang = await ladeAufgabenRang([...zusatz, ...liste.map(alsFund)]);
  const punkte = ordne([...zusatz.map((f) => punktAus(f, rang, heute)), ...sammel], heute);
  const mitPunkt = liste.map((roh) => {
    const { bezugId, schluessel, ...h } = roh;
    const v = h.anlass === "vertrag" && bezugId ? vertraege.get(bezugId) : undefined;
    return {
      punkt: istEreignis(h.anlass) ? null : punktAus(alsFund(roh), rang, heute),
      hinweis: {
        ...h,
        anker: hinweisAnker(schluessel),
        ziel: zumEintrag(h.ziel, h.anlass, bezugId),
        aufgabe: h.anlass === "aufgabe" && bezugId ? (aufgaben.get(bezugId)?.erledigen ?? null) : null,
        // Nennt der Hinweis noch einen früheren Termin, führt ihn erst der nächste Abgleich nach.
        vertrag: v?.termin === h.datum ? (v ?? null) : null,
      },
    };
  });
  return {
    hinweise: mitPunkt.map((x) => x.hinweis),
    gruppen: GRUPPEN.flatMap((gruppe) => {
      const eigene = mitPunkt.filter((x) => x.hinweis.gruppe === gruppe);
      return eigene.length > 0 ? [{ gruppe, anzahl: eigene.length, zeilen: fasseZusammen(eigene, heute) }] : [];
    }),
    ausserdem: await zeigeAn(akteur, sicht, punkte.map((punkt) => ({ art: "einzeln", punkt })), heute),
  };
}
