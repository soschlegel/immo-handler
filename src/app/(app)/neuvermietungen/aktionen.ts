"use server";

// Server Actions der Neuvermietungen (Paket „neuvermietung“). Rechte prüfen die Dienste.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { SpeichernErgebnis } from "../mietvertraege/aktionen";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { aendereAngebot, beginneNeuvermietung, brichNeuvermietungAb, sageOffenenAb, schliesseNeuvermietungAb } from "@/server/dienste/neuvermietungen";
import { speichereVertragsbedingungen } from "@/server/dienste/vertragsbedingungen";

/** Ankreuzfelder über alle Werte lesen (das versteckte „nein“ steht vorweg); fehlende bleiben weg und damit unverändert. */
function mitSchaltern(daten: FormData): Record<string, unknown> {
  const namen = ["linkAnschrift", "linkZimmer", "linkFlaeche"].filter((n) => daten.has(n));
  return { ...formularDaten(daten), ...Object.fromEntries(namen.map((n) => [n, daten.getAll(n).includes("ja")])) };
}

/** Speichert die Vertragsbedingungen (JSON des Formulars, auch unvollständig) und liefert die neue Version. */
export async function speichereVertragsbedingungenAktion(id: string, baseVersion: number, angaben: string): Promise<SpeichernErgebnis> {
  const a = await fuehreAus(async (akteur) => speichereVertragsbedingungen(akteur, id, baseVersion, JSON.parse(angaben)));
  if (!a.ok) return a.ergebnis;
  return { status: "gespeichert", version: a.wert.version, zeitpunkt: Date.now() };
}

const abgesagt = (n: number) => `${n} ${n === 1 ? "Interessent" : "Interessenten"} auf „abgesagt“ gesetzt. Bitte sagen Sie ihnen selbst Bescheid.`;

export async function beginneNeuvermietungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => beginneNeuvermietung(akteur, text(daten, "wohnungId"), mitSchaltern(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/neuvermietungen/${a.wert.id}`);
}

export async function aendereAngebotAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereAngebot(akteur, text(daten, "id"), text(daten, "baseVersion"), mitSchaltern(daten))));
}

export async function schliesseNeuvermietungAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => schliesseNeuvermietungAb(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function brichNeuvermietungAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => brichNeuvermietungAb(akteur, text(daten, "id"), text(daten, "baseVersion"))), (w) => (w.abgesagt ? abgesagt(w.abgesagt) : undefined));
}

export async function sageOffenenAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => sageOffenenAb(akteur, text(daten, "id"))), (w) => abgesagt(w.abgesagt));
}
