// Mietkonto lesen (Paket „mietkonto“): fällige Miete, Zahlungen, Saldo und Rückstand je Mietverhältnis, Karte
// „Mietrückstände“ der Übersicht und die Schonfrist (Einstellungen). Rechenregeln in `src/lib/mietkonto/`, Laden in
// `src/server/mietkonto/laden.ts`. Rechte und Sicht wie beim Mietverhältnis (Lesen ab VIEWER im Bereich); die
// Schonfrist ändert nur ADMIN über die Web-Sitzung. Kaufkandidaten haben kein Mietkonto.

import { z } from "zod";
import { heute } from "@/lib/datum";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { kontoKurz, ladeMietkonten, ladeSchonfrist, speichereSchonfrist, type KontoKurz } from "@/server/mietkonto/laden";
import { pruefe } from "./gemeinsam";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

/**
 * Mietkonto eines Mietverhältnisses mit Stufen und Monats-Anpassungen; `konto` ist null an Kaufkandidaten.
 * `ohneMietverhaeltnis`: Mietbuchungen an der Einheit ohne Mietverhältnis in dessen Laufzeit (zählen nicht).
 */
export async function holeMietkonto(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({
    where: { id: mietverhaeltnisId },
    select: {
      id: true,
      version: true,
      wohnungId: true,
      beginn: true,
      ende: true,
      kontoAb: true,
      kontoAnfangssaldoCent: true,
      mietkontoFuerMieter: true,
      mietstufen: { orderBy: { gueltigAb: "asc" } },
      mietkontoAnpassungen: { orderBy: { monat: "desc" } },
    },
  });
  const [konten, ohneMietverhaeltnis] = await Promise.all([
    ladeMietkonten([mietverhaeltnisId]),
    db.buchung.count({
      where: {
        wohnungId: mv.wohnungId,
        mietverhaeltnisId: null,
        art: "EINNAHME",
        kategorie: { in: ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] },
        datum: { gte: mv.beginn, ...(mv.ende ? { lte: mv.ende } : {}) },
      },
    }),
  ]);
  return { mv, konto: konten.get(mietverhaeltnisId) ?? null, ohneMietverhaeltnis };
}

/** Kurzfassung der Konten mehrerer Mietverhältnisse (nur sichtbare; Kaufkandidaten fehlen). */
export async function mietkontenKurz(akteur: Akteur, ids: readonly string[]): Promise<Map<string, KontoKurz>> {
  verlangeLesen(akteur);
  if (ids.length === 0) return new Map();
  const sichtbar = await db.mietverhaeltnis.findMany({
    where: undBereich({ id: { in: [...ids] } }, anWohnungBedingung(await ladeSicht(akteur))),
    select: { id: true },
  });
  const konten = await ladeMietkonten(sichtbar.map((m) => m.id));
  return new Map([...konten].map(([id, k]) => [id, kontoKurz(k)]));
}

/**
 * Karte „Mietrückstände“ der Übersicht: Mietverhältnisse im Bestand (auch beendete) mit Rückstand nach der
 * Schonfrist, ältester Rückstand zuerst.
 */
export async function listeMietrueckstaende(akteur: Akteur) {
  verlangeLesen(akteur);
  const mvs = await db.mietverhaeltnis.findMany({
    where: undBereich({ ...BESTAND_AN_WOHNUNG, beginn: { lte: heute() } }, anWohnungBedingung(await ladeSicht(akteur))),
    select: {
      id: true,
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } },
      mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
    },
  });
  const konten = await ladeMietkonten(mvs.map((m) => m.id));
  return mvs
    .flatMap((mv) => {
      const k = konten.get(mv.id);
      if (!k || k.rueckstandCent <= 0) return [];
      return [{ id: mv.id, mieter: mv.mieter.map((m) => m.name), wohnung: mv.wohnung, rueckstandCent: k.rueckstandCent, seit: k.rueckstandSeit!, saldoCent: k.saldoCent }];
    })
    .sort((a, b) => a.seit.getTime() - b.seit.getTime() || b.rueckstandCent - a.rueckstandCent);
}

/** Einstellungen des Mietkontos (lesen ab VIEWER). */
export async function holeMietkontoEinstellungen(akteur: Akteur) {
  verlangeLesen(akteur);
  return { schonfristTage: await ladeSchonfrist() };
}

const schonfristSchema = z.object({
  schonfristTage: z.coerce
    .number({ error: "Bitte eine Zahl von 0 bis 60 angeben." })
    .int("Bitte ganze Tage angeben.")
    .min(0, "Bitte eine Zahl von 0 bis 60 angeben.")
    .max(60, "Bitte eine Zahl von 0 bis 60 angeben."),
});

/** Schonfrist ändern (nur ADMIN über die Web-Sitzung). */
export async function setzeSchonfrist(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const { schonfristTage } = pruefe(schonfristSchema, eingabe);
  const vorher = await ladeSchonfrist();
  await db.$transaction(async (tx) => {
    await speichereSchonfrist(tx, schonfristTage);
    await auditEintrag(tx, akteur, "aendern", "Einstellung", "mietkonto", { schonfristTage, vorher });
  });
  return { schonfristTage };
}
