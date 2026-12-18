"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { legeApiKeyAn, widerrufeApiKey } from "@/server/dienste/api-keys";
import {
  aendereKiEndpunkt,
  legeKiEndpunktAn,
  loescheKiEndpunkt,
  schalteKiEndpunkt,
  testeKiEndpunkt,
} from "@/server/dienste/ki-endpunkte";
import { aendereRolle, ladeEin, sperreAus } from "@/server/dienste/nutzer";

/** Ergebnis des Anlegens: der Key steht nur in dieser einen Antwort. */
export type KeyAnlegenErgebnis = AktionsErgebnis | { status: "neu"; key: string; name: string; zeitpunkt: number };

export async function legeApiKeyAnAktion(_: KeyAnlegenErgebnis, daten: FormData): Promise<KeyAnlegenErgebnis> {
  const a = await fuehreAus((akteur) => legeApiKeyAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  return { status: "neu", key: a.wert.key, name: a.wert.eintrag.name, zeitpunkt: Date.now() };
}

export async function widerrufeApiKeyAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => widerrufeApiKey(akteur, text(daten, "id"))));
}

// Personen und Einladungen (nur ADMIN; die Rechte prüft der Dienst).

export async function ladeEinAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ladeEin(akteur, formularDaten(daten))));
}

export async function aendereRolleAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereRolle(akteur, formularDaten(daten))));
}

// KI-Endpunkte (nur ADMIN in der Web-Sitzung; die Rechte prüft der Dienst). Der API-Key geht nur hinein,
// nie in eine Antwort.

export async function legeKiEndpunktAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeKiEndpunktAn(akteur, formularDaten(daten))));
}

export async function aendereKiEndpunktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereKiEndpunkt(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheKiEndpunktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheKiEndpunkt(akteur, text(daten, "id"))));
}

export async function schalteKiEndpunktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => schalteKiEndpunkt(akteur, text(daten, "id"), text(daten, "aktiv") === "ja")));
}

/** Ergebnis des Verbindungstests (ohne Key). */
export type KiTestErgebnis = AktionsErgebnis | { status: "test"; ok: boolean; meldung: string; dauerMs: number; zeitpunkt: number };

export async function testeKiEndpunktAktion(_: KiTestErgebnis, daten: FormData): Promise<KiTestErgebnis> {
  const a = await fuehreAus((akteur) => testeKiEndpunkt(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  return { status: "test", ok: a.wert.ok, meldung: a.wert.meldung, dauerMs: a.wert.dauerMs, zeitpunkt: Date.now() };
}

export async function sperreAusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => sperreAus(akteur, formularDaten(daten))));
}
