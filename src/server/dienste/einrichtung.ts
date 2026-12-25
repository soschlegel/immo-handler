// Einrichten (Paket „einstieg“): Liste „Was noch fehlt“, Fortschritt, Karte der Übersicht und geführter Einstieg
// für den ersten Tag. Lesen ab VIEWER, auch per Key (REST/MCP-Art „einrichtung“; Mieter nie); Funde nur in der Sicht
// der Person (Lader src/server/einrichtung/daten.ts, Regeln src/lib/einrichtung/). Ausblenden und Wegklicken ändert
// jede Person nur für sich und nur über die Web-Sitzung.
//
// AuditLog: Ausblenden, Einblenden und Wegklicken der Karte nicht – sie ändern keine Fachdaten, nur den persönlichen
// Stand der Liste (wie der Lesestand der Erinnerungen).

import { z } from "zod";
import { heute as heuteBerechnen } from "@/lib/datum";
import { karteZeigen, werteAus, type EinrichtungsStand } from "@/lib/einrichtung/auswertung";
import { ersteSchritte } from "@/lib/einrichtung/erste-schritte";
import { findeAlles, pruefungMit } from "@/lib/einrichtung/pruefungen";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeEinrichtungsDaten, ladeErsteSchritteEingabe } from "@/server/einrichtung/daten";
import { pruefe } from "./gemeinsam";

export const MELDUNG_NUR_WEB = "Die Liste „Was noch fehlt“ blendet jede Person selbst in der Web-Oberfläche aus.";
const KARTE = "karte";
/** Höchstzahl gemerkter Funde beim Wegklicken der Karte (darüber kehrt die Karte eher zu früh als zu spät zurück). */
const KARTE_MAX = 2000;

function verlangeEigeneSitzung(akteur: Akteur): void {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

async function ausblendungen(nutzerId: string) {
  const zeilen = await db.einrichtungAusblendung.findMany({ where: { nutzerId }, select: { schluessel: true, funde: true } });
  const karte = zeilen.find((z) => z.schluessel === KARTE);
  return {
    pruefungen: new Set(zeilen.filter((z) => z.schluessel !== KARTE).map((z) => z.schluessel)),
    karte: karte ? (Array.isArray(karte.funde) ? (karte.funde as unknown[]).filter((x): x is string => typeof x === "string") : []) : null,
  };
}

export interface Einrichtung extends EinrichtungsStand {
  ersteSchritte: ReturnType<typeof ersteSchritte>;
}

/** Paket „ansicht“: Prüfungen, die die aufrufende Seite nicht zeigt; REST und MCP geben nichts an und sehen alles. */
export interface EinrichtungOptionen {
  ohne?: (pruefung: string) => boolean;
}

/** Ganze Liste mit Fortschritt und erstem Tag (Seite „Einrichten“, REST/MCP). */
export async function holeEinrichtung(akteur: Akteur, { ohne }: EinrichtungOptionen = {}): Promise<Einrichtung> {
  verlangeLesen(akteur);
  const [daten, aus, schritte] = await Promise.all([
    ladeEinrichtungsDaten(akteur, heuteBerechnen()),
    ausblendungen(akteur.nutzer.id),
    ladeErsteSchritteEingabe(akteur),
  ]);
  return { ...werteAus(findeAlles(daten), daten.verwalten, aus.pruefungen, ohne), ersteSchritte: ersteSchritte(schritte) };
}

/**
 * Karte der Übersicht: null, wenn sie nicht erscheint (nichts Nötiges offen oder weggeklickt ohne neue nötige Funde).
 * Sonst Fortschritt und die nötigen Prüfungen mit Funden (höchstens drei, mit Zahl).
 */
export async function einrichtungsKarte(akteur: Akteur, { ohne }: EinrichtungOptionen = {}) {
  verlangeLesen(akteur);
  const [daten, aus] = await Promise.all([ladeEinrichtungsDaten(akteur, heuteBerechnen()), ausblendungen(akteur.nutzer.id)]);
  const stand = werteAus(findeAlles(daten), daten.verwalten, aus.pruefungen, ohne);
  if (!karteZeigen(stand.offeneNoetige, aus.karte)) return null;
  const offen = stand.bereiche.flatMap((b) => b.pruefungen).filter((p) => p.wichtigkeit === "noetig" && p.funde.length > 0);
  return {
    fortschritt: stand.fortschritt,
    pruefungen: offen.slice(0, 3).map((p) => ({ id: p.id, titel: p.titel, anzahl: p.funde.length })),
    weitere: Math.max(0, offen.length - 3),
  };
}

/**
 * Geführter Einstieg (Übersicht ohne Wohnobjekt). `anlegen`: Darf die Person Wohnobjekte anlegen? Eingeschränkte
 * Bearbeiter nur, wenn sie für einen Eigentümer handeln (Regel `eigentuemerFuerNeuesObjekt` in sicht.ts) – das neue
 * Objekt gehört dann ihm; Betrachter und Keys mit Lesezugriff nie.
 */
export async function ladeErsteSchritte(akteur: Akteur) {
  verlangeLesen(akteur);
  const [eingabe, sicht] = await Promise.all([ladeErsteSchritteEingabe(akteur), ladeSicht(akteur)]);
  const anlegen: "ja" | "ohne-eigentuemer" | "nur-lesen" = !darfSchreiben(akteur)
    ? "nur-lesen"
    : sicht.bereich && sicht.bereich.eigentuemerIds.length === 0
      ? "ohne-eigentuemer"
      : "ja";
  return { ...ersteSchritte(eingabe), anlegen, eingeschraenkt: sicht.bereich !== null };
}

const pruefungSchema = z.object({ pruefung: z.string().trim().min(1, "Prüfung fehlt.").max(60) });

function bekanntePruefung(eingabe: unknown): string {
  const { pruefung } = pruefe(pruefungSchema, eingabe);
  if (!pruefungMit(pruefung)) throw new NichtGefundenFehler("Diese Prüfung gibt es nicht.");
  return pruefung;
}

/** „Brauche ich nicht“: Prüfung für die eigene Person ausblenden. */
export async function blendePruefungAus(akteur: Akteur, eingabe: unknown): Promise<void> {
  verlangeEigeneSitzung(akteur);
  const schluessel = bekanntePruefung(eingabe);
  const nutzerId = akteur.nutzer.id;
  await db.einrichtungAusblendung.upsert({ where: { nutzerId_schluessel: { nutzerId, schluessel } }, create: { nutzerId, schluessel }, update: {} });
}

/** „Wieder einblenden“. */
export async function blendePruefungEin(akteur: Akteur, eingabe: unknown): Promise<void> {
  verlangeEigeneSitzung(akteur);
  const schluessel = bekanntePruefung(eingabe);
  await db.einrichtungAusblendung.deleteMany({ where: { nutzerId: akteur.nutzer.id, schluessel } });
}

/** Karte der Übersicht wegklicken: merkt die nötigen Funde von jetzt (sie kehrt mit neuen zurück). */
export async function blendeKarteAus(akteur: Akteur): Promise<void> {
  verlangeEigeneSitzung(akteur);
  const nutzerId = akteur.nutzer.id;
  const [daten, aus] = await Promise.all([ladeEinrichtungsDaten(akteur, heuteBerechnen()), ausblendungen(nutzerId)]);
  const funde = werteAus(findeAlles(daten), daten.verwalten, aus.pruefungen).offeneNoetige.map((f) => f.schluessel).slice(0, KARTE_MAX);
  await db.einrichtungAusblendung.upsert({
    where: { nutzerId_schluessel: { nutzerId, schluessel: KARTE } },
    create: { nutzerId, schluessel: KARTE, funde },
    update: { funde, erstelltAm: new Date() },
  });
}
