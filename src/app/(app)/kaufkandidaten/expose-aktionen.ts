"use server";

// Server Actions des Pakets „kauf2“: Exposé auslesen, Vorschläge prüfen/übernehmen/verwerfen, Kandidat aus Exposé,
// Anzeige abrufen, Vergleichsmiete setzen. Rechte prüfen die Dienste.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { rufeAnzeigeAb } from "@/server/dienste/anzeige-abruf";
import { starteExposeAuslesen, starteVergleichsmieteVorschlag, verwerfeAuslesevorschlag } from "@/server/dienste/auslesevorschlaege";
import { uebernimmExposeVorschlag } from "@/server/dienste/expose-uebernahme";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { legeKandidatAusExposeAn } from "@/server/dienste/kandidat-aus-expose";
import { setzeVergleichsmiete } from "@/server/dienste/vergleichsmiete";
import { uebernimmVergleichsmieteVorschlag } from "@/server/dienste/vergleichsmiete-uebernahme";
import { ZUSCHNITT_FELD } from "@/server/dienste/eingang-zuordnen";
import { alsHochgeladen, dateienAus } from "@/server/formular-dateien";

const vorschlaegePfad = (wohnobjektId: string) => `/wohnobjekte/${wohnobjektId}/vorschlaege`;

export async function starteExposeAuslesenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => starteExposeAuslesen(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(vorschlaegePfad(text(daten, "wohnobjektId")));
}

export async function starteVergleichsmieteAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => starteVergleichsmieteVorschlag(akteur, text(daten, "id"), { wohnungId: text(daten, "wohnungId") || null }));
  if (!a.ok) return a.ergebnis;
  redirect(vorschlaegePfad(text(daten, "wohnobjektId")));
}

export async function verwerfeVorschlagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeAuslesevorschlag(akteur, text(daten, "id"), text(daten, "baseVersion")));
  if (!a.ok) return a.ergebnis;
  redirect(vorschlaegePfad(a.wert.wohnobjektId));
}

export async function uebernimmExposeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const felder = daten.getAll("felder").filter((x): x is string => typeof x === "string");
  const a = await fuehreAus((akteur) =>
    uebernimmExposeVorschlag(akteur, text(daten, "id"), text(daten, "baseVersion"), {
      felder,
      objektVersion: text(daten, "objektVersion"),
      einheitVersion: text(daten, "einheitVersion"),
      szenarioVersion: text(daten, "szenarioVersion"),
    }),
  );
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/rechner`);
}

export async function uebernimmVergleichsmieteAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const felder = daten.getAll("felder").filter((x): x is string => typeof x === "string");
  const a = await fuehreAus((akteur) =>
    uebernimmVergleichsmieteVorschlag(akteur, text(daten, "id"), text(daten, "baseVersion"), { felder, zielVersion: text(daten, "zielVersion") }),
  );
  if (!a.ok) return a.ergebnis;
  redirect(a.wert.wohnungId ? `/wohnungen/${a.wert.wohnungId}` : `/wohnobjekte/${a.wert.wohnobjektId}`);
}

export async function legeKandidatAusExposeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus(async (akteur) =>
    legeKandidatAusExposeAn(akteur, formularDaten(daten), await alsEineDatei(akteur, dateienAus(daten, "datei"), { titel: "Exposé" }), await alsHochgeladen(dateienAus(daten, ZUSCHNITT_FELD))),
  );
  if (!a.ok) return a.ergebnis;
  redirect(vorschlaegePfad(a.wert.wohnobjektId));
}

/** Anzeige abrufen: Fehler des Abrufs (Sperre, robots.txt …) kommen als Meldung zurück, nicht als Ausnahme. */
export async function rufeAnzeigeAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => rufeAnzeigeAb(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  if (!a.wert.ok) return { status: "fehler", meldung: a.wert.meldung };
  return { status: "ok", zeitpunkt: Date.now() };
}

export async function setzeVergleichsmieteAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const wohnungId = text(daten, "wohnungId");
  const ort = wohnungId ? { wohnungId } : { wohnobjektId: text(daten, "wohnobjektId") };
  return ergebnis(await fuehreAus((akteur) => setzeVergleichsmiete(akteur, ort, text(daten, "baseVersion"), formularDaten(daten))));
}
