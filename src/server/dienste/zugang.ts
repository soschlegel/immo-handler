// Zugang mit eingeschränkter Sicht pflegen (Paket „zugang“): je Person (Einladung) „Zugriff: alles | eingeschränkt“,
// die Eigentümer, für die sie handelt, und Freigaben je Wohnobjekt (lesen oder bearbeiten). Pflege nur ADMIN über die
// Web-Sitzung mit AuditLog. Die Einladung ist die eine Stelle dafür: Sie wird bei jeder Anfrage gelesen (Entzug wirkt
// sofort) und gilt schon vor der ersten Anmeldung.

import { z } from "zod";
import { sichtArt, zusammenfassung, type SichtbaresObjekt } from "@/lib/zugang";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import { istMieter, type Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, ladeBereichFuer, ladeSicht, type Sicht } from "@/server/access/sicht";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { merkeHinweiseVor } from "@/server/erinnerungen/vormerken";
import { adminEmails } from "@/server/umgebung";
import { pruefe, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Für diese Adresse gibt es keine Einladung.";
const ID = z.string().trim().min(1).max(50);

export const zugangSchema = z.object({
  eingeschraenkt: z.unknown().optional().transform((w) => w === true || w === "ja" || w === "true" || w === "on"),
  eigentuemerIds: z.array(ID, { error: "Ungültige Eigentümer." }).max(50).default([]),
  freigaben: z
    .array(z.object({ wohnobjektId: ID, recht: z.enum(["LESEN", "BEARBEITEN"], { error: "Bitte lesen oder bearbeiten wählen." }) }), {
      error: "Ungültige Freigaben.",
    })
    .max(500)
    .default([]),
});
export type ZugangDaten = z.output<typeof zugangSchema>;

export interface ZugangAnsicht {
  /** Id der Einladung */
  id: string;
  email: string;
  rolle: string;
  version: number;
  eingeschraenkt: boolean;
  eigentuemer: { id: string; name: string }[];
  freigaben: { wohnobjektId: string; name: string; recht: "LESEN" | "BEARBEITEN" }[];
  /** was die Person sieht (nur bei eingeschränkter Sicht) */
  objekte: SichtbaresObjekt[];
  zusammenfassung: string;
}

/** Wohnobjekte eines Bereichs mit Art der Sicht und Zahl der sichtbaren Einheiten. */
async function sichtbareObjekte(s: Sicht): Promise<SichtbaresObjekt[]> {
  const b = s.bereich;
  if (!b) return [];
  const objekte = await db.wohnobjekt.findMany({
    where: { id: { in: [...b.huellen] } },
    select: { id: true, name: true, wohnungen: { select: { id: true } } },
    orderBy: { name: "asc" },
  });
  return objekte.flatMap((o) => {
    const einheiten = o.wohnungen.filter((w) => b.wohnungen.lesen.has(w.id)).length;
    const eigenEinheiten = o.wohnungen.some((w) => b.wohnungen.lesen.has(w.id) && !b.freigaben.has(o.id));
    const art = sichtArt({
      eintraegeEigen: b.objekte.lesen.has(o.id) && !b.freigaben.has(o.id),
      freigabe: b.freigaben.get(o.id) ?? null,
      einheitenEigen: eigenEinheiten,
    });
    return art ? [{ id: o.id, name: o.name, art, einheiten }] : [];
  });
}

/** Einladung über die Adresse oder ihre Id (Seite der Person: Id in der Adresse statt der E-Mail). */
const nach = (schluessel: string) => (schluessel.includes("@") ? { email: normalisiereEmail(schluessel) } : { id: schluessel });

async function ladeEinladung(schluessel: string) {
  const e = await db.einladung.findUnique({
    where: nach(schluessel),
    select: {
      id: true,
      email: true,
      rolle: true,
      version: true,
      eingeschraenkt: true,
      eigentuemer: { select: { eigentuemer: { select: { id: true, name: true } } }, orderBy: { eigentuemer: { name: "asc" } } },
      freigaben: { select: { wohnobjektId: true, recht: true, wohnobjekt: { select: { name: true } } }, orderBy: { wohnobjekt: { name: "asc" } } },
    },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  return e;
}

/** Zugang einer Person (Einladung; Adresse oder Id) mit Zusammenfassung, was sie sieht. */
export async function holeZugang(akteur: Akteur, schluessel: string): Promise<ZugangAnsicht> {
  verlangeVerwalten(akteur);
  const e = await ladeEinladung(schluessel);
  const eingeschraenkt = e.eingeschraenkt && e.rolle !== "ADMIN";
  const objekte = eingeschraenkt
    ? await sichtbareObjekte(await ladeBereichFuer(e.email, "", e.rolle === "EDITOR", true))
    : [];
  return {
    id: e.id,
    email: e.email,
    rolle: e.rolle,
    version: e.version,
    eingeschraenkt,
    eigentuemer: e.eigentuemer.map((x) => x.eigentuemer),
    freigaben: e.freigaben.map((f) => ({ wohnobjektId: f.wohnobjektId, name: f.wohnobjekt.name, recht: f.recht })),
    objekte,
    zusammenfassung: eingeschraenkt ? zusammenfassung(objekte) : "sieht alles",
  };
}

/** Schreibt Kennzeichen, Eigentümer und Freigaben einer Einladung (in der Transaktion des Aufrufers). */
export async function schreibeZugang(tx: Tx, akteur: Akteur, einladung: { id: string; email: string; rolle: string }, d: ZugangDaten) {
  if (d.eingeschraenkt && einladung.rolle === "ADMIN") {
    throw new RegelFehler("Administratoren sehen immer alles. Für eingeschränkten Zugriff bitte zuerst die Rolle ändern.");
  }
  const eigentuemerIds = [...new Set(d.eigentuemerIds)];
  const freigaben = new Map(d.freigaben.map((f) => [f.wohnobjektId, f.recht]));
  // nacheinander: Eine Transaktion hat nur eine Verbindung (pg 9 lehnt gleichzeitige Abfragen darauf ab)
  const eigentuemer = await tx.eigentuemer.findMany({ where: { id: { in: eigentuemerIds } }, select: { id: true, name: true } });
  const objekte = await tx.wohnobjekt.findMany({ where: { id: { in: [...freigaben.keys()] } }, select: { id: true, name: true } });
  if (eigentuemer.length !== eigentuemerIds.length) throw new EingabeFehler({ eigentuemerIds: "Einen der gewählten Eigentümer gibt es nicht." });
  if (objekte.length !== freigaben.size) throw new EingabeFehler({ freigaben: "Eines der gewählten Wohnobjekte gibt es nicht." });
  await tx.einladung.update({ where: { id: einladung.id }, data: { eingeschraenkt: d.eingeschraenkt, version: { increment: 1 } } });
  await tx.einladungEigentuemer.deleteMany({ where: { einladungId: einladung.id } });
  await tx.objektFreigabe.deleteMany({ where: { einladungId: einladung.id } });
  if (eigentuemerIds.length > 0) await tx.einladungEigentuemer.createMany({ data: eigentuemerIds.map((eigentuemerId) => ({ einladungId: einladung.id, eigentuemerId })) });
  if (freigaben.size > 0) {
    await tx.objektFreigabe.createMany({ data: [...freigaben].map(([wohnobjektId, recht]) => ({ einladungId: einladung.id, wohnobjektId, recht })) });
  }
  // Paket „nachzug“: ihre Hinweise beim nächsten Aufruf neu bestimmen (neue Objekte sofort, entzogene ziehen zurück)
  await merkeHinweiseVor(tx, einladung.email);
  const namen = new Map(objekte.map((o) => [o.id, o.name]));
  await auditEintrag(tx, akteur, "zugang-setzen", "Einladung", einladung.id, {
    email: einladung.email,
    eingeschraenkt: d.eingeschraenkt,
    eigentuemer: eigentuemer.map((e) => ({ id: e.id, name: e.name })),
    freigaben: [...freigaben].map(([id, recht]) => ({ wohnobjektId: id, name: namen.get(id) ?? null, recht })),
  });
}

/**
 * Ersetzt Zugriff, Eigentümer und Freigaben einer Person (Einladung; Adresse oder Id) in einem Zug (nur ADMIN,
 * Web-Sitzung). Wirkt sofort, auch für laufende Sitzungen und API-Keys.
 */
export async function setzeZugang(akteur: Akteur, schluessel: string, baseVersion: unknown, eingabe: unknown): Promise<ZugangAnsicht> {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(zugangSchema, eingabe);
  const id = await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`LOCK TABLE "Einladung" IN SHARE ROW EXCLUSIVE MODE`);
    const e = await tx.einladung.findUnique({ where: nach(schluessel), select: { id: true, email: true, rolle: true, version: true } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    if (adminEmails().includes(normalisiereEmail(e.email))) throw new RegelFehler("Diese Adresse steht in ADMIN_EMAILS und sieht immer alles.");
    if (e.version !== version) throw new KonfliktFehler();
    await schreibeZugang(tx, akteur, e, d);
    return e.id;
  });
  return holeZugang(akteur, id);
}

/** Personen mit eingeschränkter Sicht, die für einen Eigentümer handeln (Eigentümer-Detailseite, nur ADMIN). */
export async function zugaengeDesEigentuemers(akteur: Akteur, eigentuemerId: string) {
  verlangeVerwalten(akteur);
  const zeilen = await db.einladungEigentuemer.findMany({
    where: { eigentuemerId },
    select: { einladung: { select: { id: true, email: true, rolle: true, eingeschraenkt: true } } },
    orderBy: { einladung: { email: "asc" } },
  });
  return zeilen.map((z) => ({ id: z.einladung.id, email: z.einladung.email, rolle: z.einladung.rolle, eingeschraenkt: z.einladung.eingeschraenkt }));
}

/**
 * Wer ein Wohnobjekt sieht (Wohnobjekt-Seite, nur ADMIN): Personen mit Zugriff auf alles und Personen mit
 * eingeschränkter Sicht, deren Bereich das Objekt (oder eine seiner Einheiten) enthält.
 */
export async function personenMitZugriff(akteur: Akteur, wohnobjektId: string) {
  verlangeVerwalten(akteur);
  const einladungen = await db.einladung.findMany({
    where: { rolle: { not: "MIETER" } },
    select: { email: true, rolle: true, eingeschraenkt: true },
    orderBy: { email: "asc" },
  });
  const alles = [...adminEmails().map((email) => ({ email, rolle: "ADMIN" })), ...einladungen.filter((e) => !e.eingeschraenkt || e.rolle === "ADMIN")];
  const eingeschraenkt: { email: string; rolle: string; art: SichtbaresObjekt["art"] }[] = [];
  for (const e of einladungen.filter((x) => x.eingeschraenkt && x.rolle !== "ADMIN")) {
    const objekte = await sichtbareObjekte(await ladeBereichFuer(e.email, "", e.rolle === "EDITOR", true));
    const o = objekte.find((x) => x.id === wohnobjektId);
    if (o) eingeschraenkt.push({ email: e.email, rolle: e.rolle, art: o.art });
  }
  const gesehen = new Set<string>();
  return {
    alles: alles.filter((p) => !gesehen.has(p.email) && gesehen.add(p.email)).map((p) => ({ email: p.email, rolle: p.rolle })),
    eingeschraenkt,
  };
}

/** Was die angemeldete Person sieht („Sie sehen: …“ auf dem Konto); uneingeschränkt: null. */
export async function meinZugang(akteur: Akteur): Promise<{ objekte: SichtbaresObjekt[]; zusammenfassung: string } | null> {
  verlangeLesen(akteur);
  if (istMieter(akteur) || !istEingeschraenkt(akteur)) return null;
  const objekte = await sichtbareObjekte(await ladeSicht(akteur));
  return { objekte, zusammenfassung: zusammenfassung(objekte) };
}
