"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { Eingaben, SzenarioNutzung } from "@/lib/kaufrechner";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { legeKandidatAn, setzeKandidatStatus } from "@/server/dienste/kaufkandidaten";
import { uebernimmInBestand } from "@/server/dienste/kaufkandidaten-uebernahme";
import { aendereSzenario, kopiereSzenario, legeSzenarioAn, loescheSzenario } from "@/server/dienste/szenarien";

const rechnerPfad = (wohnobjektId: string, szenarioId?: string) => `/wohnobjekte/${wohnobjektId}/rechner${szenarioId ? `?szenario=${szenarioId}` : ""}`;

export async function legeKandidatAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeKandidatAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(rechnerPfad(a.wert.wohnobjekt.id, a.wert.szenario.id));
}

export async function setzeKandidatStatusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeKandidatStatus(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function uebernimmInBestandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const darlehen = daten.getAll("darlehen").filter((x): x is string => typeof x === "string");
  const a = await fuehreAus((akteur) =>
    uebernimmInBestand(akteur, text(daten, "id"), text(daten, "baseVersion"), { szenarioId: text(daten, "szenarioId"), kaufdatum: text(daten, "kaufdatum"), darlehen, abschreibung: text(daten, "abschreibung") }),
  );
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}`);
}

export async function legeSzenarioAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const wohnobjektId = text(daten, "wohnobjektId");
  const a = await fuehreAus((akteur) => legeSzenarioAn(akteur, { wohnobjektId, name: text(daten, "name"), nutzung: text(daten, "nutzung") || undefined }));
  if (!a.ok) return a.ergebnis;
  redirect(rechnerPfad(wohnobjektId, a.wert.id));
}

export async function kopiereSzenarioAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => kopiereSzenario(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(rechnerPfad(a.wert.wohnobjektId, a.wert.id));
}

export async function loescheSzenarioAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheSzenario(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(rechnerPfad(a.wert.wohnobjektId));
}

/** Speichern aus dem Rechner (Client): Name, Nutzung, Eingaben; liefert die neue Version. */
export async function speichereSzenarioAktion(
  id: string,
  baseVersion: number,
  werte: { name: string; nutzung: SzenarioNutzung; hauptszenario?: boolean; eingaben: Eingaben },
): Promise<{ ok: true; version: number } | { ok: false; meldung: string }> {
  const a = await fuehreAus((akteur) => aendereSzenario(akteur, id, baseVersion, werte));
  if (a.ok) return { ok: true, version: a.wert.version };
  const e = a.ergebnis;
  if (e.status !== "fehler") return { ok: false, meldung: "Das hat nicht geklappt." };
  const felder = Object.values(e.feldFehler ?? {});
  return { ok: false, meldung: felder.length ? `${e.meldung} ${felder.join(" ")}` : e.meldung };
}

export async function setzeHauptszenarioAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereSzenario(akteur, text(daten, "id"), text(daten, "baseVersion"), { hauptszenario: true })));
}
