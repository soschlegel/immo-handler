// Sperre gebundener Buchungen laden (Paket „sperre“; Regeln in `src/lib/buchung-sperre.ts`). Gebündelt: für beliebig
// viele Buchungen drei Abfragen (Posten mit Herkunft, Posten aus Hauskosten, Abrechnungen), nacheinander (auch in einer
// Transaktion nutzbar). Mieter und Verweis einer Abrechnung nur, wenn sie im Bereich des Akteurs liegt.

import { heute } from "@/lib/datum";
import { jahrVon } from "@/lib/belege/jahr";
import {
  bindendeAbrechnungBedingung,
  istVorauszahlung,
  sperreVon,
  vorauszahlungsAbrechnungBedingung,
  type BindendeAbrechnung,
  type BindenderStatus,
  type Sperre,
  type SperrBuchung,
} from "@/lib/buchung-sperre";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfAmOrt, ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";

type Client = Tx | typeof db;

export const SPERR_AUSWAHL = { id: true, art: true, kategorie: true, datum: true, mietverhaeltnisId: true, verteilungJahre: true, restAnsetzenJahr: true } as const;

const spaeter = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);
const frueher = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

/**
 * Sperren der Buchungen (Id → Sperre; nicht gesperrte fehlen). Den Zugriff auf die Buchungen prüft der Aufrufer.
 * `laufendesJahr` nur für Tests.
 */
export async function ladeBuchungsSperren(client: Client, akteur: Akteur, buchungen: readonly SperrBuchung[], laufendesJahr = jahrVon(heute())): Promise<Map<string, Sperre>> {
  const aus = new Map<string, Sperre>();
  if (buchungen.length === 0) return aus;
  const ids = buchungen.map((b) => b.id);
  const abrechnung = bindendeAbrechnungBedingung();
  const direkt = await client.abrechnungsposten.findMany({ where: { buchungId: { in: ids }, abrechnung }, select: { abrechnungId: true, buchungId: true } });
  const ueberHaus = await client.abrechnungsposten.findMany({
    where: { hauskostenposten: { buchungId: { in: ids } }, abrechnung },
    select: { abrechnungId: true, hauskostenposten: { select: { buchungId: true } } },
  });
  const herkunft = new Map<string, Set<string>>();
  const merke = (abrechnungId: string, buchungId: string | null | undefined) => {
    if (!buchungId) return;
    herkunft.set(abrechnungId, (herkunft.get(abrechnungId) ?? new Set()).add(buchungId));
  };
  for (const p of direkt) merke(p.abrechnungId, p.buchungId);
  for (const p of ueberHaus) merke(p.abrechnungId, p.hauskostenposten?.buchungId);
  const mvIds = [...new Set(buchungen.filter(istVorauszahlung).map((b) => b.mietverhaeltnisId!))];
  const oder = [...(herkunft.size > 0 ? [{ id: { in: [...herkunft.keys()] } }] : []), ...(mvIds.length > 0 ? [vorauszahlungsAbrechnungBedingung(mvIds)] : [])];
  const abrechnungen: BindendeAbrechnung[] = [];
  if (oder.length > 0) {
    const roh = await client.abrechnung.findMany({
      where: { ...abrechnung, OR: oder },
      select: {
        id: true,
        jahr: true,
        status: true,
        wohnungId: true,
        zeitraumVon: true,
        zeitraumBis: true,
        mietverhaeltnisId: true,
        vorauszahlungGrundlage: true,
        mietverhaeltnis: { select: { beginn: true, ende: true, mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } } } },
      },
      orderBy: [{ jahr: "desc" }, { id: "asc" }],
    });
    for (const a of roh) {
      const imBereich = await darfAmOrt(akteur, { wohnungId: a.wohnungId }, "lesen");
      const mv = a.mietverhaeltnis;
      abrechnungen.push({
        id: a.id,
        jahr: a.jahr,
        status: a.status as BindenderStatus,
        fuer: imBereich && mv && mv.mieter.length > 0 ? mv.mieter.map((m) => m.name).join(", ") : null,
        href: imBereich ? `/abrechnungen/${a.id}` : null,
        herkunft: [...(herkunft.get(a.id) ?? [])],
        vorauszahlungen:
          a.vorauszahlungGrundlage === "GEZAHLT" && a.mietverhaeltnisId && mv
            ? { mietverhaeltnisId: a.mietverhaeltnisId, von: spaeter(a.zeitraumVon, mv.beginn), bis: mv.ende ? frueher(a.zeitraumBis, mv.ende) : a.zeitraumBis }
            : null,
      });
    }
  }
  for (const b of buchungen) {
    const s = sperreVon(b, abrechnungen, laufendesJahr);
    if (s) aus.set(b.id, s);
  }
  return aus;
}

/** Für die Buchungsliste: Sperren der Buchungen einer Seite (nur im Bereich), als einfache Werte. */
export async function buchungsSperrenFuer(akteur: Akteur, ids: string[]): Promise<Record<string, { meldung: string; href: string | null }>> {
  verlangeLesen(akteur);
  if (ids.length === 0) return {};
  const buchungen = await db.buchung.findMany({
    where: undBereich({ id: { in: ids.slice(0, 500) } }, objektOderWohnungBedingung(await ladeSicht(akteur))),
    select: SPERR_AUSWAHL,
  });
  const sperren = await ladeBuchungsSperren(db, akteur, buchungen);
  return Object.fromEntries([...sperren].map(([id, s]) => [id, { meldung: s.meldung, href: s.grund === "abrechnung" ? s.href : null }]));
}
