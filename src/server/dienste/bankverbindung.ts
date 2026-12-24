// Abweichende Bankverbindung je Wohnobjekt und je Einheit (Paket „schreiben2“): das Konto, auf das die Mieter dieses Orts zahlen.
// Ohne eigene Angabe gilt die Reihenfolge Einheit → Wohnobjekt → Eigentümer → Betreiber (src/lib/schreiben/bankverbindung.ts).
//
// Schutz wie bei der IBAN des Eigentümers (./eigentuemer.ts):
// - Ändern nur ADMIN über die Web-Sitzung, nie über REST oder MCP: Wer das Konto ändert, lenkt die Zahlungen der Mieter um.
// - Lesen ab VIEWER, auch über REST und MCP. Mit eingeschränkter Sicht nur, wenn die Person für einen Eigentümer dieses Orts
//   handelt; sonst sieht sie nur, dass eine Bankverbindung hinterlegt ist.
// - Die IBAN steht nie im AuditLog und nicht in der Suche.

import { z } from "zod";
import { geltendeBank, type BankQuelle } from "@/lib/schreiben/bankverbindung";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { handeltFuer, ladeSicht, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { eigentumDesObjekts, vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { ladeOrtsBank } from "@/server/schreiben/bank";
import { pruefe } from "./gemeinsam";
import { optText } from "./schemata";
import { ibanOpt } from "./vermieterangaben";

export type BankOrt = { wohnobjektId: string; wohnungId?: undefined } | { wohnungId: string; wohnobjektId?: undefined };

const schema = z.object({ iban: ibanOpt(), kontoinhaber: optText(200), bank: optText(200) });

function leseOrt(ort: unknown): BankOrt {
  const o = typeof ort === "object" && ort !== null ? (ort as Record<string, unknown>) : {};
  const objekt = typeof o.wohnobjektId === "string" && o.wohnobjektId ? o.wohnobjektId : null;
  const einheit = typeof o.wohnungId === "string" && o.wohnungId ? o.wohnungId : null;
  if (!!objekt === !!einheit) throw new EingabeFehler({ ort: "Bitte genau ein Wohnobjekt oder eine Einheit angeben." });
  return objekt ? { wohnobjektId: objekt } : { wohnungId: einheit as string };
}

async function verlangeGibtEs(o: BankOrt) {
  const da = o.wohnobjektId
    ? await db.wohnobjekt.findUnique({ where: { id: o.wohnobjektId }, select: { id: true } })
    : await db.wohnung.findUnique({ where: { id: o.wohnungId }, select: { id: true } });
  if (!da) throw new NichtGefundenFehler(o.wohnobjektId ? "Dieses Wohnobjekt gibt es nicht." : "Diese Einheit gibt es nicht.");
}

export interface BankAmOrt {
  /** eigene Angabe des Orts; ohne Sichtrecht `iban` usw. leer */
  eigene: { iban: string | null; kontoinhaber: string | null; bank: string | null } | null;
  /** ob der Ort eine eigene Angabe hat (auch ohne Sichtrecht) */
  hinterlegt: boolean;
  /** darf die Person die Bankverbindung sehen? */
  sichtbar: boolean;
  /** Version der eigenen Angabe, „0“ ohne */
  version: string;
  /** welche Bankverbindung Schreiben nehmen: eigene oder geerbte; null = keine (am Wohnobjekt: nur dessen eigene) */
  quelle: BankQuelle | null;
}

/** Bankverbindung an einem Ort für Karte, REST und MCP. */
export async function holeBankverbindungAmOrt(akteur: Akteur, ort: unknown): Promise<BankAmOrt> {
  verlangeLesen(akteur);
  const o = leseOrt(ort);
  await verlangeGibtEs(o);
  if (o.wohnobjektId) await verlangeWohnobjekt(akteur, o.wohnobjektId, "lesen");
  else await verlangeOrt(akteur, { wohnungId: o.wohnungId }, "lesen", "Diese Einheit gibt es nicht.");
  const s = await ladeSicht(akteur);
  const zeile = await db.bankverbindung.findUnique({ where: o.wohnobjektId ? { wohnobjektId: o.wohnobjektId } : { wohnungId: o.wohnungId } });
  let eigentuemerIds: string[];
  let quelle: BankQuelle | null;
  if (o.wohnobjektId) {
    eigentuemerIds = (await eigentumDesObjekts(db, o.wohnobjektId)).anteile.map((a) => a.eigentuemerId);
    quelle = zeile ? "objekt" : null;
  } else {
    const { vermieter } = await vermieterDerEinheit(db, o.wohnungId as string);
    eigentuemerIds = vermieter.map((v) => v.id).filter(Boolean);
    quelle = geltendeBank(await ladeOrtsBank(db, o.wohnungId as string), vermieter)?.quelle ?? null;
  }
  const sichtbar = !s.bereich || eigentuemerIds.some((id) => handeltFuer(s, id));
  return {
    eigene: zeile ? { iban: sichtbar ? zeile.iban : null, kontoinhaber: sichtbar ? zeile.kontoinhaber : null, bank: sichtbar ? zeile.bank : null } : null,
    hinterlegt: zeile !== null,
    sichtbar,
    version: zeile ? String(zeile.version) : "0",
    quelle,
  };
}

/** Setzt, ändert oder entfernt (leere IBAN) die Bankverbindung eines Orts. Nur ADMIN über die Web-Sitzung. */
export async function setzeBankverbindungAmOrt(akteur: Akteur, ort: unknown, baseVersion: unknown, eingabe: unknown): Promise<BankAmOrt> {
  verlangeVerwalten(akteur);
  const o = leseOrt(ort);
  const d = pruefe(schema, eingabe);
  if (!d.iban && (d.kontoinhaber || d.bank)) throw new EingabeFehler({ iban: "Bitte die IBAN angeben – oder alle Felder leeren, dann gilt wieder das übliche Konto." });
  await verlangeGibtEs(o);
  const wo = o.wohnobjektId ? { wohnobjektId: o.wohnobjektId } : { wohnungId: o.wohnungId as string };
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`bankverbindung:${o.wohnobjektId ?? o.wohnungId}`}))`;
    const alt = await tx.bankverbindung.findUnique({ where: wo, select: { id: true, version: true } });
    if (String(baseVersion ?? "") !== String(alt?.version ?? 0)) throw new KonfliktFehler();
    if (!alt && !d.iban) return;
    if (!d.iban) await tx.bankverbindung.delete({ where: { id: alt!.id } });
    else if (alt) await tx.bankverbindung.update({ where: { id: alt.id }, data: { iban: d.iban, kontoinhaber: d.kontoinhaber, bank: d.bank, version: { increment: 1 } } });
    else await tx.bankverbindung.create({ data: { ...wo, iban: d.iban, kontoinhaber: d.kontoinhaber, bank: d.bank } });
    await auditEintrag(tx, akteur, "bankverbindung", o.wohnobjektId ? "Wohnobjekt" : "Wohnung", (o.wohnobjektId ?? o.wohnungId) as string, { bankverbindung: d.iban ? "hinterlegt" : "keine" });
  });
  return holeBankverbindungAmOrt(akteur, o);
}
