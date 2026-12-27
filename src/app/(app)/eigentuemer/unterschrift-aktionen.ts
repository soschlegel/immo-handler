"use server";

// Server Actions zum Unterschriftsbild eines Eigentümers (Paket „unterschrift“): rufen nur den Dienst.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { loescheUnterschriftsbild, setzeUnterschriftVorgaben, speichereUnterschriftsbild, zeigeUnterschriftVorschau } from "@/server/dienste/unterschriftsbild";
import { alsHochgeladen, dateienAus } from "@/server/formular-dateien";

async function bildAus(daten: FormData) {
  return { datei: (await alsHochgeladen(dateienAus(daten, "datei")))?.inhalt ?? null, ohneHintergrund: daten.getAll("ohneHintergrund").includes("ja") };
}

export async function zeigeUnterschriftAktion(daten: FormData) {
  const a = await fuehreAus(async (akteur) => zeigeUnterschriftVorschau(akteur, text(daten, "eigentuemerId"), await bildAus(daten)));
  if (a.ok) return { ok: true as const, vorschau: a.wert };
  return { ok: false as const, meldung: (a.ergebnis.status === "fehler" && (a.ergebnis.feldFehler?.datei ?? a.ergebnis.meldung)) || "Die Vorschau ließ sich nicht erstellen." };
}

export async function hinterlegeUnterschriftAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => speichereUnterschriftsbild(akteur, text(daten, "eigentuemerId"), text(daten, "baseVersion"), { ...(await bildAus(daten)), gezeigt: text(daten, "gezeigt") })),
  );
}

export async function setzeUnterschriftVorgabenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeUnterschriftVorgaben(akteur, text(daten, "eigentuemerId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheUnterschriftAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheUnterschriftsbild(akteur, text(daten, "eigentuemerId"))));
}
