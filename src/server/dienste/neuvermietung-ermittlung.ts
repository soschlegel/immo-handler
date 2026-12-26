// „Aus der letzten Nebenkostenabrechnung ermitteln“ (Paket „neuvermietung“): lädt die jüngste verlässliche Abrechnung einer Einheit für die
// Rechnung in src/lib/neuvermietung/nebenkosten-ermittlung.ts. Nur lesend; übernommen wird über „Angebot ändern“ (neuvermietungen.ts).
//
// Verlässlich ist eine Nebenkostenabrechnung, die bindet: versendet oder erledigt (`bindendeAbrechnungBedingung`). Entwürfe nicht, und auch
// keine Hausgeldabrechnung (sie sagt nicht, was umgelegt wurde). Rechte: wer die Abrechnung der Einheit sehen darf (lesen ab VIEWER am Ort).

import { co2AnteilWirksam } from "@/lib/abrechnung";
import { bindendeAbrechnungBedingung } from "@/lib/buchung-sperre";
import { datumZuEingabe, heute } from "@/lib/datum";
import { heuteNichtUmlagefaehig, seitVermerk } from "@/lib/nebenkosten/stichtage";
import { tage } from "@/lib/nebenkosten/zeit";
import type { ErmittlungsEingabe } from "@/lib/neuvermietung/nebenkosten-ermittlung";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeStichtagsFunde } from "@/server/nebenkosten/stichtage";
import { ladeNebenkostenKontext } from "./nebenkosten-kontext";
import { UNBEKANNT_NEUVERMIETUNG } from "./neuvermietungen";

export async function holeNebenkostenErmittlung(akteur: Akteur, neuvermietungId: string) {
  verlangeLesen(akteur);
  const n = await db.neuvermietung.findUnique({ where: { id: neuvermietungId }, select: { wohnungId: true } });
  if (!n) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
  await verlangeOrt(akteur, { wohnungId: n.wohnungId }, "lesen", UNBEKANNT_NEUVERMIETUNG);
  // Mehrere Mieter im selben Jahr: die mit der längsten Mietzeit, dann ist am wenigsten hochgerechnet.
  const kandidaten = await db.abrechnung.findMany({
    where: { wohnungId: n.wohnungId, mietverhaeltnisId: { not: null }, posten: { some: { umlagefaehig: true } }, ...bindendeAbrechnungBedingung() },
    select: { id: true, jahr: true, zeitraumVon: true, zeitraumBis: true },
    orderBy: [{ jahr: "desc" }, { zeitraumBis: "desc" }, { id: "asc" }],
  });
  const juengste = kandidaten.filter((a) => a.jahr === kandidaten[0].jahr).sort((a, b) => tage({ von: b.zeitraumVon, bis: b.zeitraumBis }) - tage({ von: a.zeitraumVon, bis: a.zeitraumBis }))[0];
  if (!juengste) {
    // Anhalt ohne Aufteilung: die heutige Vorauszahlung des laufenden bzw. letzten Mietverhältnisses
    const mv = await db.mietverhaeltnis.findFirst({ where: { wohnungId: n.wohnungId }, select: { nebenkostenVorauszahlungCent: true }, orderBy: [{ beginn: "desc" }, { id: "asc" }] });
    return { abrechnung: null, vorauszahlungCent: mv?.nebenkostenVorauszahlungCent ?? null };
  }
  await verlangeOrt(akteur, { abrechnungId: juengste.id }, "lesen", UNBEKANNT_NEUVERMIETUNG);
  const k = await ladeNebenkostenKontext(db, juengste.id);
  const bruch = (z: { toString(): string } | null, m: { toString(): string } | null) => (z !== null && m !== null ? { zaehler: Number(z), nenner: Number(m) } : null);
  const funde = await ladeStichtagsFunde(db, k.a);
  const entfaellt = (p: (typeof k.a.posten)[number]) => {
    const regel = heuteNichtUmlagefaehig(p, funde.find((f) => f.postenId === p.id), heute());
    return regel && seitVermerk(regel);
  };
  const eingabe: ErmittlungsEingabe = {
    posten: k.a.posten.map((p) => ({
      id: p.id,
      bezeichnung: p.bezeichnung,
      umlagefaehig: p.umlagefaehig,
      kostenart: p.kostenart,
      betragCent: p.betragCent,
      gesamtbetragCent: p.gesamtbetragCent,
      einheitBetragCent: p.einheitBetragCent,
      anteil: bruch(p.anteilZaehler, p.anteilNenner),
      zeit: bruch(p.zeitZaehler, p.zeitNenner),
      vermerk: p.aufteilungVermerk,
      entfaellt: entfaellt(p),
    })),
    co2AnteilCent: co2AnteilWirksam({ ...k.a, co2AnteilVermieterProzent: k.a.co2AnteilVermieterProzent?.toString() ?? null }) ?? 0,
    zeitraumVon: datumZuEingabe(k.kostenzeitraum.von),
    zeitraumBis: datumZuEingabe(k.kostenzeitraum.bis),
    mietzeitTage: k.mietzeit ? tage(k.mietzeit) : tage({ von: k.a.zeitraumVon, bis: k.a.zeitraumBis }),
  };
  const imZeitraum = k.a.wohnung.mietverhaeltnisse.filter((m) => m.beginn <= k.kostenzeitraum.bis && (!m.ende || m.ende >= k.kostenzeitraum.von));
  const amMv = k.a.mietverhaeltnis?.personen ?? null;
  return {
    abrechnung: {
      id: k.a.id,
      jahr: k.a.jahr,
      mietzeitVon: k.mietzeit?.von ?? k.a.zeitraumVon,
      mietzeitBis: k.mietzeit?.bis ?? k.a.zeitraumBis,
      /** Bewohner laut Abrechnung, sonst laut Mietverhältnis; null = unbekannt */
      personen: k.a.personen ?? amMv,
      /** Abrechnung und Mietverhältnis nennen verschiedene Zahlen, oder die Mieter haben im Zeitraum gewechselt */
      bewohnerGeaendert: (k.a.personen !== null && amMv !== null && k.a.personen !== amMv) || imZeitraum.length > 1,
    },
    eingabe,
  };
}
export type NebenkostenErmittlung = Awaited<ReturnType<typeof holeNebenkostenErmittlung>>;
