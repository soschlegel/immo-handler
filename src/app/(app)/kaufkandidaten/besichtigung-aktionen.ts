"use server";

// Server Actions der Besichtigung (Paket „kauf3“). Die Aufnahme am Handy ruft sie direkt auf und bekommt die neue
// Version zurück, damit jeder Schritt sofort speichert. Rechte und Unveränderlichkeit prüfen die Dienste.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { fuehreAus, text, type Ausgang } from "@/server/aktion";
import { entferneBesichtigungsFoto, fuegeBesichtigungsFotoHinzu, schliesseBesichtigungAb } from "@/server/dienste/besichtigung-abschluss";
import { aendereBesichtigung, legeBesichtigungAn, loescheBesichtigung } from "@/server/dienste/besichtigungen";

export type BesichtigungsErgebnis<T = object> = ({ ok: true; version: number } & T) | { ok: false; meldung: string };

function alsErgebnis<T extends { version: number }>(a: Ausgang<T>): BesichtigungsErgebnis<Omit<T, "version">> {
  if (a.ok) return { ok: true, ...a.wert };
  if (a.ergebnis.status !== "fehler") return { ok: false, meldung: "Das hat nicht geklappt." };
  const felder = Object.values(a.ergebnis.feldFehler ?? {});
  return { ok: false, meldung: felder.length ? `${a.ergebnis.meldung} ${felder.join(" ")}` : a.ergebnis.meldung };
}

export async function legeBesichtigungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeBesichtigungAn(akteur, text(daten, "wohnobjektId"), formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/besichtigungen/${a.wert.id}`);
}

/** Speichert Teile eines Entwurfs (Angaben, einzelne Bauteile, Fragen). */
export async function speichereBesichtigungAktion(id: string, baseVersion: number, eingabe: Record<string, unknown>): Promise<BesichtigungsErgebnis> {
  return alsErgebnis(await fuehreAus((akteur) => aendereBesichtigung(akteur, id, baseVersion, eingabe)));
}

/** Ein Foto zu einem Bauteil (FormData: id, bauteil, datei); je Foto ein Aufruf. */
export async function ladeBesichtigungsFotoHochAktion(daten: FormData): Promise<BesichtigungsErgebnis<{ dokumentId: string }>> {
  const datei = daten.get("datei");
  const hochgeladen = datei instanceof File && datei.size > 0 ? { name: datei.name, inhalt: new Uint8Array(await datei.arrayBuffer()) } : null;
  return alsErgebnis(await fuehreAus((akteur) => fuegeBesichtigungsFotoHinzu(akteur, text(daten, "id"), text(daten, "bauteil"), hochgeladen)));
}

export async function entferneBesichtigungsFotoAktion(id: string, dokumentId: string): Promise<BesichtigungsErgebnis> {
  return alsErgebnis(await fuehreAus((akteur) => entferneBesichtigungsFoto(akteur, id, dokumentId)));
}

export async function schliesseBesichtigungAbAktion(id: string, baseVersion: number, bauteile: string[]): Promise<{ ok: true; wohnobjektId: string } | { ok: false; meldung: string }> {
  const a = await fuehreAus((akteur) => schliesseBesichtigungAb(akteur, id, baseVersion, { bauteile }));
  if (a.ok) return { ok: true, wohnobjektId: a.wert.wohnobjektId };
  return { ok: false, meldung: a.ergebnis.status === "fehler" ? a.ergebnis.meldung : "Das hat nicht geklappt." };
}

export async function loescheBesichtigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheBesichtigung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/besichtigung`);
}
