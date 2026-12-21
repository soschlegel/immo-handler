// „E-Mail-Zuordnung bestätigen“ (Paket „sicher“, Regel im Kopf von `src/server/gmail/adressen.ts`): Adressen, die
// eine Person mit eingeschränkter Sicht an Mietern, Kontakten oder Hausverwaltungen gesetzt hat, wirken für fremde
// Postfächer erst, wenn ein Administrator sie bestätigt. Nur ADMIN über die Web-Sitzung.

import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { normalisiereAdresse } from "@/server/gmail/suche";

export type AdressArt = "mieter" | "kontakt" | "hausverwaltung";
const ARTEN: readonly AdressArt[] = ["mieter", "kontakt", "hausverwaltung"];

export interface UnbestaetigteAdresse {
  art: AdressArt;
  id: string;
  email: string;
  /** Name des Mieters, Kontakts bzw. der Hausverwaltung */
  name: string;
  /** Ort in Worten (Wohnobjekt › Einheit) */
  ort: string;
  /** Link zur Stelle, an der die Adresse steht */
  href: string;
  /** Name oder E-Mail der Person, die die Adresse gesetzt hat */
  gesetztVon: string;
  /** dieselbe Adresse ist bereits bestätigt an anderer Stelle hinterlegt */
  auchAnderswo: number;
}

const UNBESTAETIGT = { emailUnbestaetigtVon: { not: null }, email: { not: null } } as const;

/** Alle unbestätigten Adressen (für Administratoren). */
export async function listeUnbestaetigteEmails(akteur: Akteur): Promise<UnbestaetigteAdresse[]> {
  verlangeVerwalten(akteur);
  const wohnung = { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } } as const;
  const [mieter, kontakte, hv] = await Promise.all([
    db.mieter.findMany({
      where: UNBESTAETIGT,
      select: { id: true, name: true, email: true, emailUnbestaetigtVon: true, mietverhaeltnis: { select: { id: true, wohnung } } },
    }),
    db.kontakt.findMany({
      where: UNBESTAETIGT,
      select: {
        id: true,
        name: true,
        firma: true,
        email: true,
        emailUnbestaetigtVon: true,
        wohnobjekt: { select: { id: true, name: true } },
        mietverhaeltnis: { select: { id: true, wohnung } },
      },
    }),
    db.hausverwaltung.findMany({ where: UNBESTAETIGT, select: { id: true, name: true, email: true, emailUnbestaetigtVon: true } }),
  ]);
  const nutzerIds = [...new Set([...mieter, ...kontakte, ...hv].map((x) => x.emailUnbestaetigtVon as string))];
  const nutzer = new Map(
    (await db.user.findMany({ where: { id: { in: nutzerIds } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name ?? u.email]),
  );
  const adressen = [...new Set([...mieter, ...kontakte, ...hv].map((x) => normalisiereAdresse(x.email) ?? (x.email ?? "").toLowerCase()))];
  const bestaetigt = await zaehleBestaetigte(adressen);
  const liste: UnbestaetigteAdresse[] = [];
  const dazu = (art: AdressArt, x: { id: string; email: string | null; emailUnbestaetigtVon: string | null }, name: string, ort: string, href: string) => {
    const email = x.email ?? "";
    liste.push({
      art,
      id: x.id,
      email,
      name,
      ort,
      href,
      gesetztVon: nutzer.get(x.emailUnbestaetigtVon ?? "") ?? "(Person nicht mehr vorhanden)",
      auchAnderswo: bestaetigt.get(normalisiereAdresse(email) ?? email.toLowerCase()) ?? 0,
    });
  };
  const einheit = (w: { id: string; bezeichnung: string; wohnobjekt: { name: string } }) => `${w.wohnobjekt.name} › ${w.bezeichnung}`;
  for (const m of mieter) {
    dazu("mieter", m, m.name, einheit(m.mietverhaeltnis.wohnung), `/mietverhaeltnisse/${m.mietverhaeltnis.id}`);
  }
  for (const k of kontakte) {
    const name = k.name || k.firma || "Kontakt";
    if (k.wohnobjekt) dazu("kontakt", k, name, k.wohnobjekt.name, `/wohnobjekte/${k.wohnobjekt.id}`);
    else if (k.mietverhaeltnis) dazu("kontakt", k, name, einheit(k.mietverhaeltnis.wohnung), `/mietverhaeltnisse/${k.mietverhaeltnis.id}`);
  }
  for (const h of hv) dazu("hausverwaltung", h, h.name, "Hausverwaltung", `/hausverwaltungen/${h.id}`);
  return liste.sort((a, b) => a.email.localeCompare(b.email) || a.name.localeCompare(b.name));
}

/** Wie oft jede Adresse bestätigt an Mietern, Kontakten und Hausverwaltungen steht. */
async function zaehleBestaetigte(adressen: string[]): Promise<Map<string, number>> {
  const karte = new Map<string, number>();
  if (adressen.length === 0) return karte;
  const where = { emailUnbestaetigtVon: null, email: { in: adressen, mode: "insensitive" as const } };
  const [a, b, c] = await Promise.all([
    db.mieter.findMany({ where, select: { email: true } }),
    db.kontakt.findMany({ where, select: { email: true } }),
    db.hausverwaltung.findMany({ where, select: { email: true } }),
  ]);
  for (const x of [...a, ...b, ...c]) {
    const k = normalisiereAdresse(x.email) ?? (x.email ?? "").toLowerCase();
    karte.set(k, (karte.get(k) ?? 0) + 1);
  }
  return karte;
}

/** Bestätigt eine Adresse: ab dann wirkt sie für alle Postfächer wie eine von einem Administrator gesetzte. */
export async function bestaetigeEmailAdresse(akteur: Akteur, art: unknown, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  if (typeof art !== "string" || !ARTEN.includes(art as AdressArt)) throw new EingabeFehler({ art: "Unbekannte Art." });
  const where = { id, emailUnbestaetigtVon: { not: null } };
  const daten = { emailUnbestaetigtVon: null };
  await db.$transaction(async (tx) => {
    const alt =
      art === "mieter"
        ? await tx.mieter.findFirst({ where, select: { email: true } })
        : art === "kontakt"
          ? await tx.kontakt.findFirst({ where, select: { email: true } })
          : await tx.hausverwaltung.findFirst({ where, select: { email: true } });
    if (!alt) throw new NichtGefundenFehler("Diese Adresse wartet nicht (mehr) auf eine Bestätigung.");
    if (art === "mieter") await tx.mieter.updateMany({ where, data: daten });
    else if (art === "kontakt") await tx.kontakt.updateMany({ where, data: daten });
    else await tx.hausverwaltung.updateMany({ where, data: daten });
    const objektArt = art === "mieter" ? "Mieter" : art === "kontakt" ? "Kontakt" : "Hausverwaltung";
    await auditEintrag(tx, akteur, "email-bestaetigen", objektArt, id, { email: alt.email });
  });
}
