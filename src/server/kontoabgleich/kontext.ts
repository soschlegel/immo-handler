// Kontext der Erkenner (Paket „konto“): Stammdaten im Bereich der Person mit dem Recht „ändern“ (eine eingeschränkte
// Person bekommt nur Vorschläge zu Orten, an denen sie buchen darf), nur Bestand. Gesammelt geladen (eine Abfrage je
// Tabelle). Ohne Akteur-Prüfung: Die Dienste prüfen vorher.

import { kautionsGuthaben, passendeKautionsBetraege } from "@/lib/kontoabgleich/kaution";
import { nameNormal } from "@/lib/kontoabgleich/umsatz";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import type { Kontext, KontextMietverhaeltnis } from "@/lib/kontoabgleich/typen";
import { BESTAND_AN_WOHNUNG, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, objektOderWohnungBedingung, undBereich, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { eigentumDerEinheiten } from "@/server/eigentum/wirksam";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { grundsteuerGebuchtFuer, ladeAufteilungen } from "./aufteilen";

/** Gemerkte Zuordnungen im Bereich (Recht „ändern“), nur zu Zielen, die es noch gibt. */
export async function zuordnungenImBereich(akteur: Akteur) {
  const s = await ladeSicht(akteur);
  return db.kontoZuordnung.findMany({ where: undBereich({}, objektOderWohnungBedingung(s, "aendern")), orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });
}

export async function ladeKontext(akteur: Akteur): Promise<Kontext> {
  const s = await ladeSicht(akteur);
  const mvs = await db.mietverhaeltnis.findMany({
    where: undBereich(BESTAND_AN_WOHNUNG, anWohnungBedingung(s, "aendern")),
    select: { id: true, wohnungId: true, beginn: true, ende: true, kautionCent: true, kaution: { select: { anlage: true } }, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
  });
  const ids = mvs.map((m) => m.id);
  const [konten, zuordnungen, darlehen, grundsteuern, guthaben, erstattungen, kautionsbewegungen] = await Promise.all([
    ladeMietkonten(ids),
    zuordnungenImBereich(akteur),
    db.darlehen.findMany({
      where: undBereich(BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(s, "aendern")),
      select: { id: true, darlehensnummer: true, restschuldStand: true },
    }),
    db.grundsteuer.findMany({
      where: { wohnung: undBereich(BESTAND_WOHNUNG, wohnungBedingung(s, "aendern")) },
      select: { wohnungId: true, jahr: true, betragCent: true, aktenzeichen: true, wohnung: { select: { wohnobjektId: true } } },
    }),
    db.abrechnung.findMany({
      where: { art: "NEBENKOSTEN", mietverhaeltnisId: { in: ids }, status: "VERSENDET", ergebnisCent: { lt: 0 } },
      select: { id: true, jahr: true, mietverhaeltnisId: true, ergebnisCent: true },
    }),
    db.buchung.findMany({
      where: { mietverhaeltnisId: { in: ids }, kategorie: "NEBENKOSTEN_ABRECHNUNG", art: "AUSGABE" },
      select: { mietverhaeltnisId: true, betragCent: true },
    }),
    // Paket „kaution“: Bewegungen gesammelt (Stand und offene Raten rechnen die Regeln des Kautions-Pakets)
    db.kautionsbewegung.findMany({ where: { mietverhaeltnisId: { in: ids } }, select: { mietverhaeltnisId: true, datum: true, art: true, betragCent: true, grund: true } }),
  ]);
  // Einheiten der Zuordnungen, die es (im Bestand) noch gibt
  const zuWohnung = [...new Set(zuordnungen.map((z) => z.wohnungId).filter((x): x is string => !!x))];
  const lebend = new Set((await db.wohnung.findMany({ where: { id: { in: zuWohnung }, ...BESTAND_WOHNUNG }, select: { id: true } })).map((w) => w.id));
  const zuMv = new Map<string, { hash: string; gueltigBis: Date | null }[]>();
  for (const z of zuordnungen) {
    if (z.art === "MIETVERHAELTNIS" && z.mietverhaeltnisId && z.ibanHash) {
      zuMv.set(z.mietverhaeltnisId, [...(zuMv.get(z.mietverhaeltnisId) ?? []), { hash: z.ibanHash, gueltigBis: z.gueltigBis }]);
    }
  }
  const mietverhaeltnisse: KontextMietverhaeltnis[] = [];
  for (const mv of mvs) {
    const k = konten.get(mv.id);
    if (!k) continue;
    const offeneMonat = k.posten.find((p) => !p.erledigt && p.art === "MIETE" && p.offenCent > 0);
    // Guthaben versendeter Abrechnungen gelten als offen, solange keine Erstattung genau dieses Betrags gebucht ist
    const erstattet = erstattungen.filter((b) => b.mietverhaeltnisId === mv.id).map((b) => b.betragCent);
    const offeneGuthaben = guthaben
      .filter((a) => a.mietverhaeltnisId === mv.id && !erstattet.includes(-a.ergebnisCent!))
      .map((a) => ({ id: a.id, jahr: a.jahr, offenCent: a.ergebnisCent! }));
    const nachzahlungen = k.posten
      .filter((p) => p.art === "ABRECHNUNG" && !p.erledigt && p.offenCent > 0 && p.abrechnungId)
      .map((p) => ({ id: p.abrechnungId!, jahr: p.abrechnungsJahr ?? 0, offenCent: p.offenCent }));
    mietverhaeltnisse.push({
      id: mv.id,
      wohnungId: mv.wohnungId,
      beginn: mv.beginn,
      ende: mv.ende,
      stufen: k.grundlage.stufen,
      anpassungen: k.grundlage.anpassungen,
      aeltesteOffeneCent: offeneMonat ? offeneMonat.offenCent : null,
      offeneAbrechnungen: [...nachzahlungen, ...offeneGuthaben],
      ibans: zuMv.get(mv.id) ?? [],
      mieterNamen: mv.mieter.map((m) => nameNormal(m.name)).filter((n) => n.length >= 3),
      kaution: (() => {
        const bew = kautionsbewegungen.filter((b) => b.mietverhaeltnisId === mv.id);
        return {
          passend: passendeKautionsBetraege({ vereinbartCent: mv.kautionCent, beginn: mv.beginn, anlage: mv.kaution?.anlage ?? null, bewegungen: bew }),
          guthabenCent: kautionsGuthaben(bew),
        };
      })(),
    });
  }
  // Paket „aufteilen“: gemerkte Aufteilungen (alle Teile im Bereich) und die im Jahr gebuchte Grundsteuer ihrer Einheiten
  const aufteilungen = await ladeAufteilungen(akteur, zuordnungen);
  // Paket „konto3“: auch für alle Einheiten mit erfasster Grundsteuer (gemeinsame Lastschrift erkennen)
  const gsEinheiten = [...new Set(grundsteuern.map((g) => g.wohnungId))];
  const grundsteuerGebucht = await grundsteuerGebuchtFuer([...aufteilungen.flatMap((a) => a.teile.flatMap((t) => (t.wohnungId ? [t.wohnungId] : []))), ...gsEinheiten]);
  const eigentum = await eigentumDerEinheiten(db, gsEinheiten);
  const eigentuemerVon = (wohnungId: string) => {
    const ids = (eigentum.get(wohnungId)?.anteile ?? []).map((a) => a.eigentuemerId).sort();
    return ids.length ? ids.join(",") : null;
  };
  return {
    aufteilungen,
    grundsteuerGebucht,
    mietverhaeltnisse,
    darlehen: darlehen.map((d) => ({
      id: d.id,
      nummer: d.darlehensnummer ? schluesselNormal(d.darlehensnummer) || null : null,
      ibans: zuordnungen.filter((z) => z.art === "DARLEHEN" && z.darlehenId === d.id && z.ibanHash).map((z) => z.ibanHash!),
      nummernGemerkt: zuordnungen.filter((z) => z.art === "DARLEHEN" && z.darlehenId === d.id && z.schluessel).map((z) => z.schluessel!),
      restschuldStand: d.restschuldStand,
    })),
    hausgeld: zuordnungen
      .filter((z) => z.art === "HAUSGELD" && z.wohnungId && lebend.has(z.wohnungId) && z.schluessel)
      .map((z) => ({ vertragsnummer: z.schluessel!, wohnungId: z.wohnungId!, ibanHash: z.ibanHash, betragCent: z.betragCent })),
    grundsteuern: grundsteuern.map(({ wohnung, ...g }) => ({
      ...g,
      aktenzeichen: g.aktenzeichen ? schluesselNormal(g.aktenzeichen) || null : null,
      wohnobjektId: wohnung.wohnobjektId,
      eigentuemer: eigentuemerVon(g.wohnungId),
    })),
    grundsteuerZuordnungen: zuordnungen
      .filter((z) => z.art === "GRUNDSTEUER" && z.wohnungId && lebend.has(z.wohnungId) && z.schluessel)
      .map((z) => ({ kassenzeichen: z.schluessel!, wohnungId: z.wohnungId!, ibanHash: z.ibanHash })),
  };
}
