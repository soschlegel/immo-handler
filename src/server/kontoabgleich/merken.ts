// Zuordnung merken (Paket „konto“): nur durch Bestätigung eines Vorschlags. Was gemerkt wird:
// - Mietzahlung, Nebenkostenabrechnung, kombinierte Zahlung: IBAN → Mietverhältnis (mehrere IBANs je Mietverhältnis
//   möglich, z. B. wenn eine andere Person zahlt), „gültig bis“ = Mietende.
// - Darlehensrate: IBAN und Darlehensnummer → Darlehen.
// - Hausgeld, Sonderumlage, Abrechnungsergebnis: Vertragsnummer und IBAN → Einheit (Hausgeld zusätzlich der Betrag).
//   Eine Vertragsnummer gehört zu genau einer Einheit: eine frühere Zuordnung derselben Nummer wird umgehängt.
// - Grundsteuer: Kassenzeichen und IBAN → Einheit (ebenso eindeutig je Kassenzeichen).
// Der fachliche Ort (Einheit bzw. Wohnobjekt) bestimmt, wer die Zuordnung sieht. Gespeichert nur Hash und Maske der
// IBAN, nie der Klartext.

import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import type { Tx } from "@/server/db";

export interface MerkUmsatz {
  ibanHash: string | null;
  ibanMaske: string | null;
  betragCent: number;
}

type Daten = {
  art: "MIETVERHAELTNIS" | "DARLEHEN" | "HAUSGELD" | "GRUNDSTEUER";
  schluessel: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  darlehenId: string | null;
  betragCent: number | null;
  gueltigBis: Date | null;
};

async function datenFuer(tx: Tx, v: Vorschlag, u: MerkUmsatz): Promise<Daten | null> {
  const z = v.ziel;
  const leer = { schluessel: null, wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, darlehenId: null, betragCent: null, gueltigBis: null };
  switch (v.art) {
    case "MIETE":
    case "MIETE_MIT_NACHZAHLUNG":
    case "NK_ABRECHNUNG":
    case "KAUTION": {
      if (!z.mietverhaeltnisId || !u.ibanHash) return null;
      const mv = await tx.mietverhaeltnis.findUnique({ where: { id: z.mietverhaeltnisId }, select: { wohnungId: true, ende: true } });
      if (!mv) return null;
      return { ...leer, art: "MIETVERHAELTNIS", wohnungId: mv.wohnungId, mietverhaeltnisId: z.mietverhaeltnisId, gueltigBis: mv.ende };
    }
    case "DARLEHEN": {
      if (!z.darlehenId || (!u.ibanHash && !z.vertragsnummer)) return null;
      const d = await tx.darlehen.findUnique({ where: { id: z.darlehenId }, select: { wohnobjektId: true, wohnungId: true } });
      if (!d) return null;
      return { ...leer, art: "DARLEHEN", schluessel: z.vertragsnummer ?? null, wohnobjektId: d.wohnungId ? null : d.wohnobjektId, wohnungId: d.wohnungId, darlehenId: z.darlehenId };
    }
    case "HAUSGELD":
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
      if (!z.wohnungId || !z.vertragsnummer) return null;
      return { ...leer, art: "HAUSGELD", schluessel: z.vertragsnummer, wohnungId: z.wohnungId, betragCent: v.art === "HAUSGELD" ? Math.abs(u.betragCent) : null };
    case "GRUNDSTEUER":
      if (!z.wohnungId || !z.kassenzeichen) return null;
      return { ...leer, art: "GRUNDSTEUER", schluessel: z.kassenzeichen, wohnungId: z.wohnungId };
    default:
      return null;
  }
}

/** Ergebnis des Merkens: Id und ob die Zuordnung dabei neu angelegt wurde (Paket „konto3“, für das Zurücknehmen). */
export interface Gemerkt {
  id: string;
  neu: boolean;
  /** Paket „abgleich“: neu oder mit anderen Angaben – nur dann ändern sich Vorschläge anderer Umsätze */
  geaendert: boolean;
}

/** Merkt die Zuordnung zum bestätigten Vorschlag; liefert Id und „neu“ oder null (nichts zu merken). */
export async function merkeZuordnungInTx(tx: Tx, akteur: Akteur, v: Vorschlag, u: MerkUmsatz): Promise<Gemerkt | null> {
  const d = await datenFuer(tx, v, u);
  if (!d) return null;
  const eindeutig = d.art === "HAUSGELD" || d.art === "GRUNDSTEUER";
  // nur im eigenen Bereich umhängen bzw. ergänzen
  const bereich = objektOderWohnungBedingung(await ladeSicht(akteur), "aendern");
  const vorhanden = await tx.kontoZuordnung.findFirst({
    where: undBereich(
      eindeutig
        ? { art: d.art, schluessel: d.schluessel }
        : { art: d.art, ibanHash: u.ibanHash, mietverhaeltnisId: d.mietverhaeltnisId, darlehenId: d.darlehenId, schluessel: d.art === "DARLEHEN" ? d.schluessel : undefined },
      bereich,
    ),
    select: { id: true, betragCent: true, ibanHash: true, ibanMaske: true, wohnungId: true, wohnobjektId: true, mietverhaeltnisId: true, darlehenId: true, schluessel: true, gueltigBis: true },
  });
  const iban = { ibanHash: u.ibanHash ?? vorhanden?.ibanHash ?? null, ibanMaske: u.ibanHash ? u.ibanMaske : (vorhanden?.ibanMaske ?? null) };
  const daten = { ...d, ...iban, betragCent: d.betragCent ?? vorhanden?.betragCent ?? null };
  const z = vorhanden
    ? await tx.kontoZuordnung.update({ where: { id: vorhanden.id }, data: daten })
    : await tx.kontoZuordnung.create({ data: { ...daten, erstelltVon: akteur.nutzer.id } });
  await auditEintrag(tx, akteur, vorhanden ? "aendern" : "anlegen", "KontoZuordnung", z.id, {
    art: z.art,
    ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }),
    ...(z.ibanMaske ? { iban: z.ibanMaske } : {}),
  });
  const gleich =
    !!vorhanden &&
    (["betragCent", "ibanHash", "wohnungId", "wohnobjektId", "mietverhaeltnisId", "darlehenId", "schluessel"] as const).every((k) => vorhanden[k] === z[k]) &&
    vorhanden.gueltigBis?.getTime() === z.gueltigBis?.getTime();
  return { id: z.id, neu: !vorhanden, geaendert: !gleich };
}
