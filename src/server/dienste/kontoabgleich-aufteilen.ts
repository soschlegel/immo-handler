// Aufteilen eines offenen Umsatzes auf mehrere Einheiten bzw. Objekte (Paket „aufteilen“, Entscheidung des
// Eigentümers „Ja, mit gemerkter Aufteilung“). Anlass: Eine Gemeinde bucht die Grundsteuer zweier Wohnungen in einer
// Lastschrift ab. Rechte wie Buchen (ab EDITOR, auch per Schreib-Key), Recht „ändern“ an jedem Ort der Zeilen; nur
// eigene Umsätze.
//
// Regeln:
// - Zeilen: Ort (Einheit oder Wohnobjekt), Betrag; gemeinsam Kategorie und Beschreibung. Mindestens zwei Zeilen,
//   jeder Ort einmal, Summe genau der Betrag des Umsatzes (`src/lib/kontoabgleich/aufteilung.ts`, Regel 4).
// - Nicht für Miete, Nebenkosten-Vorauszahlung und Nebenkostenabrechnung (das Mietkonto verteilt eine Zahlung je
//   Mietverhältnis Monat für Monat – dafür „Mietzahlung“ bzw. „Miete mit Nachzahlung“) und nicht für Zins und
//   Tilgung (eine Darlehensrate gehört zu genau einem Darlehen und führt dessen Restschuld nach – dafür
//   „Darlehensrate“). Kaution wird nie gebucht.
// - Schon gebucht? je Zeile (`pruefeZeilenSchonGebucht`): Eine Zeile mit Befund braucht eine Entscheidung –
//   „verknuepfen“ (übernimmt die vorhandene Buchung, bucht nichts neu) oder „trotzdem“ (ausdrücklich). Ohne
//   Entscheidung wird nichts gebucht (422 mit den Zeilen).
//   Paket „abgleich“: ebenso, wenn es an einem der Orte eine Buchung über den ganzen Betrag gibt (`gesamt`) – dann nur mit
//   `trotzdem` am Umsatz (oder gar nicht aufteilen, sondern verknüpfen). Angerechnet wird höchstens der Rest einer Buchung.
// - Ergebnis: je Zeile eine Buchung (bzw. die verknüpfte), alle Ids am einen Umsatz. Zurücknehmen
//   (`kontoabgleich-zuruecknehmen.ts`) löscht die neu angelegten Buchungen der Zeilen, verknüpfte nie.
// - Merken (nur mit IBAN der Gegenseite): Regel „nach erfasster Jahres-Grundsteuer“ (nur Kategorie Grundsteuer, nur
//   Einheiten), „feste Anteile“ (Promille aus den Beträgen), „gleichmäßig“ oder „nach Wohnfläche“ (nur Einheiten);
//   optional ein Schlüssel aus dem Verwendungszweck (z. B. das Kassenzeichen), dann nur Umsätze mit diesem Schlüssel.

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { kategoriePasstZuArt, KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { AUFTEIL_REGELN, AUFTEILBARE_KATEGORIEN, pruefeZeilen, ZEILEN_FEHLER_TEXT, type AufteilRegel, type GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";
import { leseGrundsteuer, schluesselNormal } from "@/lib/kontoabgleich/muster";
import { aufteilText } from "@/lib/kontoabgleich/texte";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import type { ZeilenBefund } from "@/lib/kontoabgleich/vorhanden";
import { BESTAND_OBJEKT, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektEintraegeBedingung, undBereich, verlangeOrt, wohnungBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { zieleFuer, type VorhandeneBuchung } from "@/server/kontoabgleich/anzeige";
import { bucheAufteilungInTx, grundsteuerGebuchtFuer, merkeAufteilungInTx, ortSchluessel, pruefeGesamt, pruefeZeilenSchonGebucht, type ZeilePlan } from "@/server/kontoabgleich/aufteilen";
import { bewerteOffeneNeu, merkeNeubewertungVorInTx } from "@/server/kontoabgleich/neu-bewerten";
import { gekuerzterVorschlag } from "@/server/kontoabgleich/speichern";
import { pruefe } from "./gemeinsam";
import { MELDUNG_ERLEDIGT, UMSATZ_UNBEKANNT } from "./kontoabgleich-pruefliste";
import { euroPflicht, optText } from "./schemata";

const INHALT_LEER = { gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, gegenseiteHash: null } as const;
const ORT_UNBEKANNT = "Diesen Ort gibt es nicht.";
const leerZuNull = z.literal("").transform(() => null);

export const MELDUNG_NICHT_AUFTEILBAR =
  "Diese Kategorie lässt sich nicht aufteilen: Miete und Nebenkosten verteilt das Mietkonto je Mietverhältnis, Zins und Tilgung gehören zu genau einem Darlehen.";

const zeileSchema = z.object({
  wohnungId: optText(50),
  wohnobjektId: optText(50),
  betrag: euroPflicht("Bitte den Betrag angeben."),
  /** nur bei Befund „schon gebucht?“: vorhandene Buchung übernehmen oder ausdrücklich trotzdem buchen */
  entscheidung: z.enum(["verknuepfen", "trotzdem"]).nullish().or(leerZuNull),
});

export const aufteilenSchema = z.object({
  kategorie: z.enum(AUFTEILBARE_KATEGORIEN, { error: MELDUNG_NICHT_AUFTEILBAR }),
  beschreibung: optText(200),
  zeilen: z.array(zeileSchema, { error: "Bitte die Zeilen angeben." }).min(2, "Bitte mindestens zwei Zeilen angeben.").max(20, "Höchstens 20 Zeilen."),
  merken: z.boolean().nullish(),
  regel: z.enum(AUFTEIL_REGELN).nullish().or(leerZuNull),
  schluessel: optText(50),
  /** Paket „abgleich“: Buchung über den ganzen Betrag vorhanden – geprüft, trotzdem aufteilen */
  trotzdem: z.boolean().nullish(),
});

async function ladeEigenen(akteur: Akteur, id: string) {
  const u = await db.kontoumsatz.findFirst({ where: { id, nutzerId: akteur.nutzer.id } });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  return u;
}

/** Eingabe prüfen, Rechte an allen Orten, „schon gebucht?“ je Zeile (schreibt nichts). */
async function plane(akteur: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const e = pruefe(aufteilenSchema, eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  const alt = u.vorschlag as unknown as Vorschlag | null;
  if (alt?.art === "KAUTION" || alt?.art === "KAUTION_WEITERLEITUNG") throw new RegelFehler("Eine Kaution wird nicht gebucht und nicht aufgeteilt.");
  const zeilen = e.zeilen.map((z, i) => {
    if (!z.wohnungId === !z.wohnobjektId) throw new EingabeFehler({ [`zeilen.${i}.ort`]: "Bitte genau einen Ort wählen: Einheit oder Wohnobjekt." });
    const zeile: { wohnungId?: string; wohnobjektId?: string; betragCent: number; entscheidung: "verknuepfen" | "trotzdem" | null } = z.wohnungId
      ? { wohnungId: z.wohnungId, betragCent: z.betrag, entscheidung: z.entscheidung ?? null }
      : { wohnobjektId: z.wohnobjektId!, betragCent: z.betrag, entscheidung: z.entscheidung ?? null };
    return zeile;
  });
  // Rechte an allen Orten vor allem anderen (auch vor „schon gebucht?“: nichts über fremde Buchungen verraten)
  for (const z of zeilen) await verlangeOrt(akteur, z, "aendern", ORT_UNBEKANNT);
  const richtung = u.betragCent > 0 ? "EINNAHME" : "AUSGABE";
  if (!kategoriePasstZuArt(e.kategorie, richtung)) {
    throw new EingabeFehler({ kategorie: `„${KATEGORIE_BEZEICHNUNG[e.kategorie]}“ passt nicht zu einem ${richtung === "EINNAHME" ? "Eingang" : "Ausgang"}.` });
  }
  const fehler = pruefeZeilen(
    u.betragCent,
    zeilen.map((z) => ({ ort: ortSchluessel(z), cent: z.betragCent })),
  );
  if (fehler) throw new EingabeFehler({ zeilen: ZEILEN_FEHLER_TEXT[fehler] });
  const jahr = (e.kategorie === "GRUNDSTEUER" ? leseGrundsteuer(u.verwendungszweck ?? "").jahr : null) ?? u.datum.getUTCFullYear();
  const befunde = await pruefeZeilenSchonGebucht(u, e.kategorie, zeilen, jahr, akteur);
  const nurVerknuepfen = zeilen.every((z, i) => z.entscheidung === "verknuepfen" && befunde[i]?.befund);
  const gesamt = nurVerknuepfen || befunde.every((b) => b?.befund) ? null : await pruefeGesamt(u, e.kategorie, zeilen, akteur);
  return { e, u, alt, zeilen, gesamt, befunde: befunde.map((b) => (b?.befund && b.befund !== "doppelzahlung" ? { befund: b.befund, kandidaten: b.kandidaten } : null)) };
}

export interface AufteilPruefung {
  /** je Zeile: Befund „schon gebucht?“ und vorhandene Buchungen zum Verknüpfen (nur im Bereich) */
  zeilen: { befund: ZeilenBefund | null; vorhandene: VorhandeneBuchung[] }[];
  /** Paket „abgleich“: Buchung über den ganzen Betrag an einem der Orte (null = keine) */
  gesamt: { vorhandene: VorhandeneBuchung[] } | null;
}

/** Prüft eine Aufteilung, ohne zu buchen (Dialog und REST mit `nurPruefen`). */
export async function pruefeKontoAufteilung(akteur: Akteur, id: string, eingabe: unknown): Promise<AufteilPruefung> {
  const p = await plane(akteur, id, eingabe);
  const anzeige = await zieleFuer(
    akteur,
    [...p.befunde, p.gesamt].map((b): Vorschlag => ({ art: "BUCHUNG", sicher: false, ziel: {}, gruende: [], vorhandene: b?.kandidaten ?? [] })),
  );
  return { zeilen: p.befunde.map((b, i) => ({ befund: b?.befund ?? null, vorhandene: b ? anzeige[i].ziele.vorhandene : [] })), gesamt: p.gesamt ? { vorhandene: anzeige.at(-1)!.ziele.vorhandene } : null };
}

export interface AufteilErgebnis {
  buchungIds: string[];
  neu: number;
  verknuepft: number;
  gemerkt: boolean;
  /** Paket „abgleich“: Teil der verknüpften Zeilen, den der Rest ihrer Buchungen nicht deckt (0 = ganz gedeckt) */
  ungedecktCent: number;
}

function regelFuer(e: z.output<typeof aufteilenSchema>, zeilen: readonly { wohnungId?: string }[]): AufteilRegel {
  const nurEinheiten = zeilen.every((z) => !!z.wohnungId);
  const regel = e.regel ?? (e.kategorie === "GRUNDSTEUER" && nurEinheiten ? "GRUNDSTEUER" : "FEST");
  if (regel === "GRUNDSTEUER" && e.kategorie !== "GRUNDSTEUER") throw new EingabeFehler({ regel: "„Nach erfasster Jahres-Grundsteuer“ gibt es nur für die Kategorie Grundsteuer." });
  if ((regel === "GRUNDSTEUER" || regel === "WOHNFLAECHE") && !nurEinheiten) throw new EingabeFehler({ regel: "Nach Grundsteuer bzw. Wohnfläche lässt sich nur auf Einheiten aufteilen." });
  return regel;
}

/** Teilt einen offenen Umsatz auf (siehe Dateikopf). */
export async function teileKontoumsatzAuf(akteur: Akteur, id: string, eingabe: unknown): Promise<AufteilErgebnis> {
  const { e, u, alt, zeilen, befunde, gesamt } = await plane(akteur, id, eingabe);
  const offen: number[] = [];
  const plan: ZeilePlan[] = zeilen.map((z, i) => {
    const ort = z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId };
    const b = befunde[i];
    if (!b) {
      if (z.entscheidung === "verknuepfen") throw new RegelFehler(`Zeile ${i + 1}: Es gibt keine vorhandene Buchung zum Verknüpfen.`);
      return { ...ort, betragCent: z.betragCent };
    }
    if (!z.entscheidung) offen.push(i + 1);
    return { ...ort, betragCent: z.betragCent, ...(z.entscheidung === "verknuepfen" ? { verknuepfen: b.kandidaten } : {}) };
  });
  if (offen.length > 0) {
    throw new RegelFehler(`Möglicherweise schon gebucht (Zeile ${offen.join(", ")}): bitte je Zeile mit der vorhandenen Buchung verknüpfen oder nach Prüfung „trotzdem buchen“ wählen.`);
  }
  if (gesamt && e.trotzdem !== true) {
    throw new RegelFehler("Möglicherweise schon gebucht: An einem der Orte gibt es schon eine Buchung über den ganzen Betrag. Bitte den Umsatz damit verknüpfen oder nach Prüfung „trotzdem aufteilen“ bestätigen.");
  }
  const merken = e.merken === true;
  if (merken && !u.ibanHash) throw new EingabeFehler({ merken: "Dieser Umsatz hat keine IBAN der Gegenseite – die Aufteilung lässt sich nicht merken." });
  const regel = merken ? regelFuer(e, zeilen) : null;
  const schluessel = e.schluessel ? schluesselNormal(e.schluessel) : null;
  if (merken && schluessel !== null && schluessel.length < 4) throw new EingabeFehler({ schluessel: "Der Schlüssel braucht mindestens vier Buchstaben oder Ziffern." });
  const kategorie = e.kategorie as BuchungsKategorie;
  const jahr = (kategorie === "GRUNDSTEUER" ? leseGrundsteuer(u.verwendungszweck ?? "").jahr : null) ?? u.datum.getUTCFullYear();
  const herkunft = { herkunft: "kontoabgleich", importId: u.importId };
  const alleVerknuepft = plan.every((z) => (z.verknuepfen?.length ?? 0) > 0);
  const ergebnis = await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: alleVerknuepft ? "VERKNUEPFT" : "GEBUCHT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const g = await bucheAufteilungInTx(tx, akteur, u, { kategorie, beschreibung: e.beschreibung ?? aufteilText(kategorie, { datum: u.datum, jahr }) }, plan, herkunft);
    const gemerkt = merken ? await merkeAufteilungInTx(tx, akteur, u, { kategorie, regel: regel!, schluessel }, plan) : null;
    if (gemerkt) await merkeNeubewertungVorInTx(tx, akteur);
    const v: Vorschlag = {
      art: "AUFTEILUNG",
      sicher: false,
      // Paket „konto3“: beim Bestätigen gemerkte Aufteilung (für das Zurücknehmen)
      ziel: { kategorie, jahr, ...(gemerkt ? { gemerktZuordnungId: gemerkt.id, gemerktNeu: gemerkt.neu } : {}) },
      gruende: [],
      aufteilung: { kategorie, zuordnungId: gemerkt?.id ?? alt?.aufteilung?.zuordnungId, regel: regel ?? alt?.aufteilung?.regel, zeilen: g.zeilen, hinweise: [] },
    };
    await tx.kontoumsatz.update({
      where: { id },
      data: { ...INHALT_LEER, buchungIds: g.buchungIds, vorschlag: gekuerzterVorschlag(v) as unknown as Prisma.InputJsonObject, wohnungId: null, ruecklageCent: null },
    });
    const trotzdem = zeilen.flatMap((z, i) => (z.entscheidung === "trotzdem" && befunde[i] ? [i + 1] : []));
    const verknuepft = plan.filter((z) => z.verknuepfen?.length).length;
    await auditEintrag(tx, akteur, "aufteilen", "Kontoumsatz", id, {
      kategorie,
      buchungen: g.buchungIds,
      teile: zeilen.map(ortSchluessel),
      ...(verknuepft ? { verknuepft } : {}),
      ...(trotzdem.length ? { trotzdem } : {}),
      ...(gesamt ? { trotzdemGesamt: true } : {}),
      ...(g.ungedecktCent ? { ungedecktCent: g.ungedecktCent } : {}),
      gemerkt: gemerkt !== null,
      ...herkunft,
    });
    return { buchungIds: g.buchungIds, neu: plan.length - verknuepft, verknuepft, gemerkt: gemerkt !== null, ungedecktCent: g.ungedecktCent };
  });
  if (ergebnis.gemerkt || ergebnis.verknuepft > 0) await bewerteOffeneNeu(akteur, ergebnis.gemerkt ? {} : { mitBuchungen: ergebnis.buchungIds });
  return ergebnis;
}

// ---------------------------------------------------------------------------
// Grundlagen für den Dialog
// ---------------------------------------------------------------------------

export interface AufteilOrt {
  /** „wohnung:id“ bzw. „wohnobjekt:id“ */
  wert: string;
  text: string;
  /** Wohnfläche in Hundertstel m² (null = nicht erfasst; Wohnobjekt immer null) */
  flaecheHundertstel: number | null;
  /** je Jahr: erfasste Grundsteuer (null = keine) */
  grundsteuer: Record<number, { jahresCent: number | null }>;
  /** gebuchte Grundsteuer je Monat der Jahre (für `gebuchtImJahr`) */
  gebucht: GebuchtEintrag[];
}

/** Orte, an denen die Person buchen darf (Bestand), mit Wohnfläche und Grundsteuer der Jahre (nur lesen). */
export async function ladeAufteilGrundlagen(akteur: Akteur, jahre: readonly number[]): Promise<AufteilOrt[]> {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const ws = await db.wohnung.findMany({
    where: undBereich(BESTAND_WOHNUNG, wohnungBedingung(s, "aendern")),
    select: { id: true, bezeichnung: true, wohnflaecheQm: true, wohnobjekt: { select: { name: true } } },
    orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }, { id: "asc" }],
  });
  const os = await db.wohnobjekt.findMany({ where: undBereich(BESTAND_OBJEKT, objektEintraegeBedingung(s, "aendern")), select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  const jahrListe = [...new Set(jahre)];
  const ids = ws.map((w) => w.id);
  const gs = ids.length && jahrListe.length ? await db.grundsteuer.findMany({ where: { wohnungId: { in: ids }, jahr: { in: jahrListe } }, select: { wohnungId: true, jahr: true, betragCent: true } }) : [];
  const gebucht = await grundsteuerGebuchtFuer(ids);
  return [
    ...ws.map((w) => ({
      wert: `wohnung:${w.id}`,
      text: `${w.wohnobjekt.name} / ${w.bezeichnung}`,
      flaecheHundertstel: w.wohnflaecheQm === null ? null : Math.round(Number(w.wohnflaecheQm) * 100),
      grundsteuer: Object.fromEntries(jahrListe.map((j) => [j, { jahresCent: gs.find((g) => g.wohnungId === w.id && g.jahr === j)?.betragCent ?? null }])),
      gebucht: gebucht.filter((g) => g.wohnungId === w.id && jahrListe.includes(Number(g.monat.slice(0, 4)))),
    })),
    ...os.map((o) => ({ wert: `wohnobjekt:${o.id}`, text: `${o.name} (am Objekt)`, flaecheHundertstel: null, grundsteuer: {}, gebucht: [] })),
  ];
}

// ---------------------------------------------------------------------------
// Gemerkte Aufteilung bearbeiten
// ---------------------------------------------------------------------------

export const aufteilungAendernSchema = z.object({
  kategorie: z.enum(AUFTEILBARE_KATEGORIEN, { error: MELDUNG_NICHT_AUFTEILBAR }),
  regel: z.enum(AUFTEIL_REGELN, { error: "Bitte die Regel wählen." }),
  schluessel: optText(50),
  /** nur bei Regel FEST: Anteile in Promille je Teil (Reihenfolge der Teile), Summe 1000 */
  promille: z.array(z.coerce.number({ error: "Bitte ganze Promille angeben." }).int("Bitte ganze Promille angeben.").min(0).max(1000)).nullish(),
});

const ZUORDNUNG_UNBEKANNT = "Diese Zuordnung gibt es nicht.";

/** Ändert Kategorie, Regel, Schlüssel bzw. feste Anteile einer gemerkten Aufteilung (Orte bleiben). */
export async function aendereKontoAufteilung(akteur: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const e = pruefe(aufteilungAendernSchema, eingabe ?? {});
  const z = await db.kontoZuordnung.findUnique({ where: { id }, select: { id: true, art: true, ibanHash: true, wohnobjektId: true, wohnungId: true, teile: { orderBy: { reihenfolge: "asc" } } } });
  if (!z || z.art !== "AUFGETEILT") throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
  await verlangeOrt(akteur, z, "aendern", ZUORDNUNG_UNBEKANNT);
  for (const t of z.teile) await verlangeOrt(akteur, t, "aendern", ZUORDNUNG_UNBEKANNT);
  const nurEinheiten = z.teile.every((t) => !!t.wohnungId);
  if (e.regel === "GRUNDSTEUER" && e.kategorie !== "GRUNDSTEUER") throw new EingabeFehler({ regel: "„Nach erfasster Jahres-Grundsteuer“ gibt es nur für die Kategorie Grundsteuer." });
  if ((e.regel === "GRUNDSTEUER" || e.regel === "WOHNFLAECHE") && !nurEinheiten) throw new EingabeFehler({ regel: "Nach Grundsteuer bzw. Wohnfläche lässt sich nur auf Einheiten aufteilen." });
  if (e.regel === "FEST" && (!e.promille || e.promille.length !== z.teile.length || e.promille.reduce((s, p) => s + p, 0) !== 1000)) {
    throw new EingabeFehler({ promille: "Die festen Anteile müssen zusammen 1000 Promille ergeben." });
  }
  const schluessel = e.schluessel ? schluesselNormal(e.schluessel) : null;
  if (schluessel !== null && schluessel.length < 4) throw new EingabeFehler({ schluessel: "Der Schlüssel braucht mindestens vier Buchstaben oder Ziffern." });
  // Paket „abgleich“: ohne Gegenkonto (von Hand hinterlegt) ist der Schlüssel das einzige Merkmal
  if (schluessel === null && !z.ibanHash) throw new EingabeFehler({ schluessel: "Ohne Gegenkonto braucht die Aufteilung einen Schlüssel aus dem Verwendungszweck (z. B. das Kassenzeichen)." });
  await db.$transaction(async (tx) => {
    await tx.kontoZuordnung.update({ where: { id }, data: { kategorie: e.kategorie, regel: e.regel, schluessel } });
    for (const [i, t] of z.teile.entries()) await tx.kontoZuordnungTeil.update({ where: { id: t.id }, data: { promille: e.regel === "FEST" ? e.promille![i] : null } });
    await auditEintrag(tx, akteur, "aendern", "KontoZuordnung", id, { art: "AUFGETEILT", felder: ["kategorie", "regel", "schluessel", "promille"], regel: e.regel, kategorie: e.kategorie });
    await merkeNeubewertungVorInTx(tx, akteur);
  });
  await bewerteOffeneNeu(akteur);
  return { id };
}
