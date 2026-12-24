// Anlässe des Pakets „kaution“:
// - „kaution-offen“: Die Kaution ist nach der Schonfrist des Mietkontos nicht vollständig eingegangen (Raten nach § 551
//   Abs. 2 BGB, Regeln in src/lib/kaution/regeln.ts). Nur, wenn die Kaution in der App geführt wird (Angaben oder eine
//   Einzahlung erfasst) – sonst meldete jeder Altbestand ohne erfasste Einzahlung; den deckt die Einrichtungs-Prüfung
//   „Kaution vereinbart, aber kein Eingang erfasst“. Nicht bei einer Bürgschaft, nicht nach der Abrechnung, nicht nach
//   dem Ende. Kette je Mietverhältnis (eine Teilzahlung verschiebt „seit“, kein neuer Hinweis). Daten: offener Betrag,
//   ob die Schwelle des § 569 Abs. 2a erreicht ist (1/0).
// - „kaution-abrechnen“: Mietverhältnis beendet (Ende ≤ heute) und Kaution noch abzurechnen (`nochAbzurechnen`, Regel 7 in
//   src/lib/kaution/regeln.ts; nicht, wenn sie zurückgezahlt oder als erledigt markiert ist), solange ein Guthaben oder ein
//   vorläufiger Einbehalt besteht, sonst (nur vereinbart, nichts erfasst) bis sechs Monate nach der Rückgabe. Stichtag =
//   Rückgabe laut abgeschlossenem Auszugsprotokoll, sonst Mietende; die Anzeige nennt die Frist des § 548 BGB.
// - „mahnfrist“: Die Frist der neuesten Zahlungserinnerung bzw. Mahnung eines Mietverhältnisses ist abgelaufen und von
//   ihren Forderungen ist laut Mietkonto noch etwas offen. Daten: offener Betrag, Mahnung (1) oder Erinnerung (0).

import { datumZuEingabe } from "@/lib/datum";
import { ersteKaltmiete, istBeendet, istGeldkaution, kautionRueckstand, kautionsStand, nochAbzurechnen, ratenplan, schwelleSicherheit, verjaehrungNachRueckgabe } from "@/lib/kaution/regeln";
import { lesePosten, nochOffen } from "@/lib/mahnwesen/regeln";
import { BESTAND_AN_MIETVERHAELTNIS, BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anMietverhaeltnisBedingung, anWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeSchonfrist } from "@/server/mietkonto/laden";
import type { AnlassDefinition, Fund } from "../typen";
import { alleKonten } from "./rueckstaende";

export const kautionAnlass: AnlassDefinition = {
  anlaesse: ["kaution-offen", "kaution-abrechnen"],
  async finde({ sicht, heute }) {
    const [schonfristTage, mvs] = await Promise.all([
      ladeSchonfrist(),
      db.mietverhaeltnis.findMany({
        where: undBereich(
          { ...BESTAND_AN_WOHNUNG, beginn: { lte: heute }, OR: [{ kautionCent: { gt: 0 } }, { kautionsbewegungen: { some: {} } }] },
          anWohnungBedingung(sicht),
        ),
        select: {
          id: true,
          beginn: true,
          ende: true,
          kautionCent: true,
          kaltmieteCent: true,
          mietstufen: { select: { gueltigAb: true, kaltmieteCent: true } },
          kaution: { select: { anlage: true, abgerechnetAm: true } },
          kautionErledigung: { select: { datum: true } },
          kautionsbewegungen: { select: { art: true, betragCent: true, grund: true, datum: true } },
          uebergabeprotokolle: { where: { art: "AUSZUG", status: "ABGESCHLOSSEN" }, select: { datum: true } },
        },
      }),
    ]);
    const funde: Fund[] = [];
    for (const mv of mvs) {
      if (mv.kaution?.abgerechnetAm) continue;
      const stand = kautionsStand(mv.kautionCent, mv.kautionsbewegungen);
      if (!istBeendet(mv.ende, heute)) {
        const gefuehrt = mv.kaution !== null || stand.eingezahltCent > 0;
        if (!gefuehrt || !istGeldkaution(mv.kaution?.anlage)) continue;
        const r = kautionRueckstand(ratenplan(mv.kautionCent, mv.beginn), stand.eingezahltCent, { stichtag: heute, schonfristTage });
        if (!r) continue;
        funde.push({
          anlass: "kaution-offen",
          schluessel: `kaution-offen:${mv.id}:${datumZuEingabe(r.seit)}`,
          kette: `kaution-offen:${mv.id}`,
          bezugId: mv.id,
          datum: r.seit,
          daten: { offenCent: r.offenCent, schwelle: schwelleSicherheit(r, ersteKaltmiete(mv)) ? 1 : 0 },
        });
        continue;
      }
      const rueckgabe = mv.uebergabeprotokolle[0]?.datum ?? null;
      const stichtag = rueckgabe ?? mv.ende!;
      if (!nochAbzurechnen({ abgerechnetAm: null, erledigtAm: mv.kautionErledigung?.datum ?? null, ende: mv.ende }, stand, heute)) continue;
      const etwasDa = stand.guthabenCent > 0 || stand.vorlaeufigCent > 0;
      if (!etwasDa && verjaehrungNachRueckgabe(stichtag).getTime() < heute.getTime()) continue;
      funde.push({ anlass: "kaution-abrechnen", schluessel: `kaution-abrechnen:${mv.id}`, bezugId: mv.id, datum: stichtag, daten: { abRueckgabe: rueckgabe ? 1 : 0 } });
    }
    return { funde };
  },
};

export const mahnfristAnlass: AnlassDefinition = {
  anlaesse: ["mahnfrist"],
  async finde({ sicht, heute, lauf }) {
    const schreiben = await db.mahnschreiben.findMany({
      // Mietverhältnisse mit einer abgelaufenen Frist; je Mietverhältnis zählt das neueste Schreiben (unten)
      where: undBereich({ ...BESTAND_AN_MIETVERHAELTNIS, mietverhaeltnis: { ...BESTAND_AN_MIETVERHAELTNIS.mietverhaeltnis, mahnschreiben: { some: { fristBis: { lt: heute } } } } }, anMietverhaeltnisBedingung(sicht)),
      select: { id: true, mietverhaeltnisId: true, art: true, fristBis: true, posten: true },
      orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }, { id: "asc" }],
    });
    if (schreiben.length === 0) return { funde: [] };
    const konten = await alleKonten(lauf, heute);
    const funde: Fund[] = [];
    const gesehen = new Set<string>();
    for (const m of schreiben) {
      if (gesehen.has(m.mietverhaeltnisId)) continue;
      gesehen.add(m.mietverhaeltnisId);
      if (m.fristBis.getTime() >= heute.getTime()) continue;
      const k = konten.get(m.mietverhaeltnisId);
      const posten = lesePosten(m.posten);
      if (!k || !nochOffen(k.posten, posten.map((p) => p.schluessel))) continue;
      const offenCent = k.posten.filter((p) => posten.some((x) => x.schluessel === p.schluessel)).reduce((s, p) => s + p.offenCent, 0);
      funde.push({ anlass: "mahnfrist", schluessel: `mahnfrist:${m.id}`, bezugId: m.mietverhaeltnisId, datum: m.fristBis, daten: { offenCent, mahnung: m.art === "MAHNUNG" ? 1 : 0 } });
    }
    return { funde };
  },
};
