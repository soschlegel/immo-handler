// E-Mail-Regeln: Absender-Adresse oder „@domain“ → Ziel (Hausverwaltung, Wohnobjekt, Wohnung, Mietverhältnis).
// Lesen ab VIEWER, anlegen und ändern ab EDITOR, löschen ab EDITOR über die Web-Sitzung (Unterangabe). Neue Regeln
// erweitern zugleich die Adressen, nach denen der Abruf sucht.

import type { Prisma } from "@/generated/prisma/client";
import { ortVon } from "@/lib/dokument-ort";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import { verlangeUneingeschraenkt } from "@/server/access/sicht";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { normalisiereAdresse } from "@/server/gmail/suche";
import { haengeAnhaengeUm } from "./emails";
import { istDoppelt, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese Regel gibt es nicht.";

export const ZIEL_ARTEN = ["hausverwaltung", "wohnobjekt", "wohnung", "mietverhaeltnis"] as const;
export type ZielArt = (typeof ZIEL_ARTEN)[number];

const ZIEL_FELD = {
  hausverwaltung: "hausverwaltungId",
  wohnobjekt: "wohnobjektId",
  wohnung: "wohnungId",
  mietverhaeltnis: "mietverhaeltnisId",
} as const;

/** „art:id“ → Ziel, oder null. */
export function leseZiel(wert: unknown): { art: ZielArt; id: string } | null {
  if (typeof wert !== "string") return null;
  const [art, id, ...rest] = wert.trim().split(":");
  if (rest.length || !(ZIEL_ARTEN as readonly string[]).includes(art) || !/^[A-Za-z0-9_-]{1,50}$/.test(id ?? "")) return null;
  return { art: art as ZielArt, id };
}

const MIT_ZIEL = {
  hausverwaltung: { select: { id: true, name: true } },
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } },
  mietverhaeltnis: {
    select: {
      id: true,
      wohnung: { select: { bezeichnung: true } },
      mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
    },
  },
} as const;

export async function listeRegeln(akteur: Akteur) {
  verlangeLesen(akteur);
  // Eingeschränkte Sicht (Paket „zugang“): Regeln wirken auf alle Postfächer und nennen fremde Ziele – gesperrt.
  verlangeUneingeschraenkt(akteur);
  return db.emailRegel.findMany({ include: MIT_ZIEL, orderBy: { muster: "asc" } });
}

async function pruefeZiel(tx: Tx, z: { art: ZielArt; id: string }) {
  const where = { where: { id: z.id }, select: { id: true } } as const;
  const da =
    z.art === "hausverwaltung"
      ? await tx.hausverwaltung.findUnique(where)
      : z.art === "wohnobjekt"
        ? await tx.wohnobjekt.findUnique(where)
        : z.art === "wohnung"
          ? await tx.wohnung.findUnique(where)
          : await tx.mietverhaeltnis.findUnique(where);
  if (!da) throw new NichtGefundenFehler("Dieses Ziel gibt es nicht.");
}

interface RegelOrt {
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  abrechnungId: null;
  hausverwaltungId: string | null;
}

/** Ort, an den eine Regel die E-Mail hängt (Hausverwaltung: deren einziges Wohnobjekt, sonst kein Ort). */
async function regelOrt(tx: Tx, z: { art: ZielArt; id: string }): Promise<RegelOrt> {
  const leer: RegelOrt = { wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, abrechnungId: null, hausverwaltungId: null };
  if (z.art === "wohnobjekt") return { ...leer, wohnobjektId: z.id };
  if (z.art === "wohnung") return { ...leer, wohnungId: z.id };
  if (z.art === "mietverhaeltnis") return { ...leer, mietverhaeltnisId: z.id };
  const objekte = await tx.wohnobjekt.findMany({ where: { hausverwaltungId: z.id }, select: { id: true }, take: 2 });
  return { ...leer, hausverwaltungId: z.id, wohnobjektId: objekte.length === 1 ? objekte[0].id : null };
}

/** Eingabe für Anlegen und Ändern: Muster, Ziel und „vorhandene mit zuordnen“. */
function leseRegelEingabe(eingabe: unknown): { muster: string; ziel: { art: ZielArt; id: string }; mitZuordnen: boolean } {
  const roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const fehler: Record<string, string> = {};
  const muster = normalisiereAdresse(typeof roh.muster === "string" ? roh.muster : "");
  if (!muster) fehler.muster = "Bitte eine E-Mail-Adresse oder „@domain“ angeben (ohne Leerzeichen und Anführungszeichen).";
  const ziel = leseZiel(roh.ziel);
  if (!ziel) fehler.ziel = "Bitte ein Ziel wählen.";
  if (!muster || !ziel) throw new EingabeFehler(fehler);
  return { muster, ziel, mitZuordnen: roh.mitZuordnen === true || roh.mitZuordnen === "ja" };
}

/** Datenbankfelder des Ziels; die anderen Ziel-Felder leer (eine Regel hat genau ein Ziel). */
function zielDaten(ziel: { art: ZielArt; id: string }) {
  return { hausverwaltungId: null, wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, [ZIEL_FELD[ziel.art]]: ziel.id };
}

/** Vorhandene, nicht von Hand zugeordnete E-Mails des Musters nach dem Ziel zuordnen; Anhänge gehen mit. */
async function ordneVorhandeneZu(tx: Tx, muster: string, ziel: { art: ZielArt; id: string }): Promise<number> {
  const passend: Prisma.EmailWhereInput = muster.startsWith("@") ? { vonAdresse: { endsWith: muster } } : { vonAdresse: muster };
  const mails = await tx.email.findMany({
    where: { ...passend, zuordnungVonHand: false },
    select: { id: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true, hausverwaltungId: true },
  });
  const ort = await regelOrt(tx, ziel);
  for (const m of mails) {
    await tx.email.update({
      where: { id: m.id },
      data: { ...ort, hausverwaltungId: ort.hausverwaltungId ?? m.hausverwaltungId, version: { increment: 1 } },
    });
    await haengeAnhaengeUm(tx, m.id, ortVon(m), ortVon(ort));
  }
  return mails.length;
}

const DOPPELT = "Für diese Adresse gibt es schon eine Regel.";

/**
 * Regel anlegen (ab EDITOR). `mitZuordnen` = „ja“: vorhandene, nicht von Hand zugeordnete E-Mails dieses
 * Absenders (bzw. dieser Domain) werden sofort nach der Regel zugeordnet.
 */
export async function legeRegelAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  // Eingeschränkte Sicht (Paket „zugang“): Regeln wirken auf alle Postfächer und nennen fremde Ziele – gesperrt.
  verlangeUneingeschraenkt(akteur);
  const { muster, ziel, mitZuordnen } = leseRegelEingabe(eingabe);
  try {
    return await db.$transaction(async (tx) => {
      await pruefeZiel(tx, ziel);
      const regel = await tx.emailRegel.create({ data: { muster, [ZIEL_FELD[ziel.art]]: ziel.id } as Prisma.EmailRegelUncheckedCreateInput });
      const zugeordnet = mitZuordnen ? await ordneVorhandeneZu(tx, muster, ziel) : 0;
      await auditEintrag(tx, akteur, "anlegen", "EmailRegel", regel.id, { muster, ziel: `${ziel.art}:${ziel.id}`, zugeordnet });
      return { regel, zugeordnet };
    });
  } catch (f) {
    if (istDoppelt(f)) throw new EingabeFehler({ muster: DOPPELT });
    throw f;
  }
}

/**
 * Regel ändern (ab EDITOR, wie Anlegen): Muster und Ziel, mit Version. `mitZuordnen` wie beim Anlegen (nur für das
 * neue Muster; von Hand zugeordnete E-Mails bleiben). Schon zugeordnete Mails des alten Musters bleiben, wo sie sind.
 * Ein neues Muster holt der nächste Abruf für den Importzeitraum nach (es steht nicht in `erledigteAdressen`).
 */
export async function aendereRegel(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  // Eingeschränkte Sicht (Paket „zugang“): Regeln wirken auf alle Postfächer und nennen fremde Ziele – gesperrt.
  verlangeUneingeschraenkt(akteur);
  const version = pruefeVersion(baseVersion);
  const { muster, ziel, mitZuordnen } = leseRegelEingabe(eingabe);
  try {
    return await db.$transaction(async (tx) => {
      const alt = await tx.emailRegel.findUnique({ where: { id } });
      if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
      await pruefeZiel(tx, ziel);
      const { count } = await tx.emailRegel.updateMany({
        where: { id, version },
        data: { muster, ...zielDaten(ziel), version: { increment: 1 } },
      });
      if (count === 0) throw new RegelFehler("Wurde inzwischen geändert. Bitte die Seite neu laden.");
      const zugeordnet = mitZuordnen ? await ordneVorhandeneZu(tx, muster, ziel) : 0;
      await auditEintrag(tx, akteur, "aendern", "EmailRegel", id, {
        ...(alt.muster !== muster ? { musterVorher: alt.muster } : {}),
        muster,
        ziel: `${ziel.art}:${ziel.id}`,
        zugeordnet,
      });
      return { regel: await tx.emailRegel.findUniqueOrThrow({ where: { id } }), zugeordnet };
    });
  } catch (f) {
    if (istDoppelt(f)) throw new EingabeFehler({ muster: DOPPELT });
    throw f;
  }
}

export async function loescheRegel(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  // Eingeschränkte Sicht (Paket „zugang“): Regeln wirken auf alle Postfächer und nennen fremde Ziele – gesperrt.
  verlangeUneingeschraenkt(akteur);
  await db.$transaction(async (tx) => {
    const r = await tx.emailRegel.findUnique({ where: { id } });
    if (!r) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.emailRegel.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "EmailRegel", id, { muster: r.muster });
  });
}
