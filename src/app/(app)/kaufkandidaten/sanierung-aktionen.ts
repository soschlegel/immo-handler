"use server";

// Server Actions des Pakets „kauf3“: Zustand und Sanierung, Richtwerte, Unterlagenliste, Hinweise, KI-Vorschläge,
// Finanzierungsübersicht. Rechte prüfen die Dienste.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { erzeugeFinanzierungsuebersicht } from "@/server/dienste/finanzierungsuebersicht";
import { setzeRichtwert } from "@/server/dienste/richtwerte";
import { setzeBauteilZustand } from "@/server/dienste/sanierung";
import { starteSanierungsVorschlag, starteWegPruefung, uebernimmSanierungsVorschlag, uebernimmWegPruefung } from "@/server/dienste/sanierung-vorschlaege";
import { setzeUnterlage } from "@/server/dienste/unterlagen";
import { setzeHinweisStatus, uebernimmHinweisInSzenario } from "@/server/dienste/unterlagen-hinweise";

type Rueckgabe = { ok: true; version: number } | { ok: false; meldung: string };

function meldungAus(e: AktionsErgebnis): string {
  if (e.status !== "fehler") return "Das hat nicht geklappt.";
  const felder = Object.values(e.feldFehler ?? {});
  return felder.length ? `${e.meldung} ${felder.join(" ")}` : e.meldung;
}

/** Ein Bauteil speichern (aus der Karte „Zustand und Sanierung“); liefert die neue Version. */
export async function setzeZustandAktion(
  wohnobjektId: string,
  bauteil: string,
  baseVersion: number,
  werte: { zustand: string; erneuertJahr: number | null; mengeHundertstel: number | null; eigenerBetragCent: number | null; gemeinschaft: boolean | null; notiz: string | null },
): Promise<Rueckgabe> {
  const a = await fuehreAus((akteur) => setzeBauteilZustand(akteur, wohnobjektId, bauteil, baseVersion, werte));
  return a.ok ? { ok: true, version: a.wert.version } : { ok: false, meldung: meldungAus(a.ergebnis) };
}

export async function setzeRichtwertAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeRichtwert(akteur, { bauteil: text(daten, "bauteil"), von: text(daten, "von"), bis: text(daten, "bis") })));
}

export async function setzeUnterlageAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = { schluessel: text(daten, "schluessel"), status: text(daten, "status") || undefined, dokumentId: daten.has("dokumentId") ? text(daten, "dokumentId") || null : undefined };
  return ergebnis(await fuehreAus((akteur) => setzeUnterlage(akteur, text(daten, "wohnobjektId"), text(daten, "version"), eingabe)));
}

export async function starteSanierungsVorschlagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => starteSanierungsVorschlag(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${text(daten, "wohnobjektId")}/zustand`);
}

export async function starteWegPruefungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => starteWegPruefung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${text(daten, "wohnobjektId")}/unterlagen`);
}

export async function uebernimmSanierungsVorschlagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const bauteile = daten.getAll("felder").filter((x): x is string => typeof x === "string");
  const versionen = Object.fromEntries(bauteile.map((b) => [b, Number(text(daten, `version_${b}`) || 0)]));
  const a = await fuehreAus((akteur) => uebernimmSanierungsVorschlag(akteur, text(daten, "id"), text(daten, "baseVersion"), { bauteile, versionen }));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/zustand`);
}

export async function uebernimmWegPruefungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const funde = daten.getAll("felder").filter((x): x is string => typeof x === "string").map(Number);
  const a = await fuehreAus((akteur) => uebernimmWegPruefung(akteur, text(daten, "id"), text(daten, "baseVersion"), { funde }));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/unterlagen`);
}

export async function setzeHinweisStatusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeHinweisStatus(akteur, text(daten, "id"), text(daten, "baseVersion"), { status: text(daten, "status") })));
}

export async function uebernimmHinweisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const [szenarioId, szenarioVersion] = text(daten, "szenario").split(":");
  return ergebnis(await fuehreAus((akteur) => uebernimmHinweisInSzenario(akteur, text(daten, "id"), { szenarioId, szenarioVersion, ziel: text(daten, "ziel") })));
}

/** Erzeugt das PDF für die Bank und öffnet es (Download über die Datei-Route des Dokuments). */
export async function erzeugeFinanzierungsuebersichtAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) =>
    erzeugeFinanzierungsuebersicht(akteur, text(daten, "szenarioId"), {
      bestand: daten.getAll("bestand").includes("ja"),
      steuer: daten.getAll("steuer").includes("ja"),
      eigentuemerId: text(daten, "eigentuemerId") || null,
    }),
  );
  if (!a.ok) return a.ergebnis;
  redirect(`/dokumente/${a.wert.dokumentId}?erzeugt=1`);
}
