"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { bereichAdresse } from "@/lib/einstellungen/bereiche";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { legeApiKeyAn, widerrufeApiKey } from "@/server/dienste/api-keys";
import { bestaetigeEmailAdresse } from "@/server/dienste/email-bestaetigung";
import {
  aendereKiEndpunkt,
  legeKiEndpunktAn,
  loescheKiEndpunkt,
  schalteKiEndpunkt,
  testeKiEndpunkt,
} from "@/server/dienste/ki-endpunkte";
import { setzeImportzeitraum, stosseGmailAbrufAn, trenneGmailVerbindung } from "@/server/dienste/gmail-verbindung";
import { aendereRolle, ladeEin, sperreAus } from "@/server/dienste/nutzer";
import { starteTexterkennungNachlauf } from "@/server/dienste/texterkennung";
import { aendereVermieterangaben, legeVermieterangabenAn, loescheVermieterangaben } from "@/server/dienste/vermieterangaben";
import { setzeZugang } from "@/server/dienste/zugang";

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
  // Paket „einstieg2“: Zuordnung gleich beim Einladen (mehrere Eigentümer, Freigaben je Wohnobjekt wie bei „Zugriff“)
  const eingabe = { ...formularDaten(daten), ...zuordnungAus(daten) };
  return ergebnis(await fuehreAus((akteur) => ladeEin(akteur, eingabe)));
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

// Gmail (nur ADMIN in der Web-Sitzung; die Rechte prüft der Dienst). Verbinden selbst läuft über
// /api/gmail/verbinden und /api/gmail/callback; Tokens gehen nie in eine Antwort.

export async function stosseGmailAbrufAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => stosseGmailAbrufAn(akteur, text(daten, "id"))));
}

export async function setzeImportzeitraumAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => setzeImportzeitraum(akteur, text(daten, "id"), text(daten, "baseVersion"), text(daten, "importzeitraum"))),
  );
}

/** Trennen; danach zurück zu Einstellungen › Automatik mit festem Hinweis (auch wenn der Widerruf bei Google scheiterte). */
export async function trenneGmailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => trenneGmailVerbindung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(bereichAdresse("automatik", { abfrage: `gmail=${a.wert.widerrufFehler ? "getrennt-ohne-widerruf" : "getrennt"}`, anker: "gmail" }));
}

/** „E-Mail-Zuordnung bestätigen“ (nur ADMIN; die Rechte prüft der Dienst). */
export async function bestaetigeEmailAdresseAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => bestaetigeEmailAdresse(akteur, text(daten, "art"), text(daten, "id"))));
}

// Vermieter-Angaben für Mietverträge (nur ADMIN in der Web-Sitzung; die Rechte prüft der Dienst).

export async function legeVermieterangabenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeVermieterangabenAn(akteur, formularDaten(daten))));
}

export async function aendereVermieterangabenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereVermieterangaben(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheVermieterangabenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheVermieterangaben(akteur, text(daten, "id"))));
}

/** Texterkennung: Nachlauf für alle geeigneten Dokumente ohne Text (nur ADMIN, Paket „ocr“). */
export async function starteTexterkennungNachlaufAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => starteTexterkennungNachlauf(akteur)));
}

/** Eigentümer (mehrfach) und Freigaben je Wohnobjekt („freigabe:<id>“) aus dem Formular. */
function zuordnungAus(daten: FormData) {
  const freigaben = [...daten.entries()]
    .filter(([name, wert]) => name.startsWith("freigabe:") && typeof wert === "string" && wert)
    .map(([name, wert]) => ({ wohnobjektId: name.slice("freigabe:".length), recht: wert as string }));
  return { eigentuemerIds: daten.getAll("eigentuemerIds").filter((x): x is string => typeof x === "string"), freigaben };
}

/**
 * Zugriff einer Person (Paket „zugang“): „alles“ oder „eingeschränkt“, Eigentümer (Ankreuzfelder `eigentuemerIds`)
 * und Freigaben je Wohnobjekt (`freigabe:<Id>` = LESEN | BEARBEITEN, leer = keine).
 */
export async function setzeZugangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = {
    eingeschraenkt: text(daten, "zugriff") === "eingeschraenkt",
    ...zuordnungAus(daten),
  };
  return ergebnis(await fuehreAus((akteur) => setzeZugang(akteur, text(daten, "id"), text(daten, "version"), eingabe)));
}
