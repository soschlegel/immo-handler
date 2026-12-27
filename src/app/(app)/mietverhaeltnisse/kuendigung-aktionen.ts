"use server";

// Server Actions für Kündigungen und die Aufgaben zum Auszug (Paket „kuendigung“): rufen nur die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { legeAuszugAufgabenAn } from "@/server/dienste/auszug-aufgaben";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { bestaetigeKuendigung, erzeugeKuendigungsbestaetigung, nimmKuendigungZurueck } from "@/server/dienste/kuendigung-ablauf";
import { einsetzerAusFormular } from "@/server/dienste/unterschrift-einsetzen";
import { aendereKuendigung, legeKuendigungAn, loescheKuendigung, setzeKuendigungsregeln } from "@/server/dienste/kuendigungen";
import { dateienAus } from "@/server/formular-dateien";

/** Angaben des Formulars; `quelle` bestimmt, ob das Dokument bleibt (Feld fehlt), entfällt (leer), gewählt oder hochgeladen wird. */
function eingabeAus(daten: FormData): Record<string, unknown> {
  const { dokumentId, ...rest } = formularDaten(daten);
  const quelle = text(daten, "quelle");
  if (quelle === "dokument") {
    if (!dokumentId) throw new EingabeFehler({ dokumentId: "Bitte ein Dokument wählen." });
    return { ...rest, dokumentId };
  }
  return quelle === "kein" ? { ...rest, dokumentId: "" } : rest;
}

async function dateiAus(akteur: Akteur, daten: FormData) {
  if (text(daten, "quelle") !== "datei") return null;
  const datei = await alsEineDatei(akteur, dateienAus(daten, "datei"), { titel: "Kündigung" });
  if (!datei) throw new EingabeFehler({ datei: "Bitte eine Datei wählen oder oben „Kein Dokument“ einstellen." });
  return datei;
}

export async function legeKuendigungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus(async (a) => legeKuendigungAn(a, text(daten, "mietverhaeltnisId"), eingabeAus(daten), await dateiAus(a, daten))));
}

export async function aendereKuendigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus(async (a) => aendereKuendigung(a, text(daten, "id"), text(daten, "baseVersion"), eingabeAus(daten), await dateiAus(a, daten))));
}

export async function loescheKuendigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => loescheKuendigung(a, text(daten, "id"))));
}

export async function setzeKuendigungsregelnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeKuendigungsregeln(a, text(daten, "mietverhaeltnisId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function bestaetigeKuendigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((a) => bestaetigeKuendigung(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))), (r) => {
    if (!r.hinweis) return undefined;
    const spaet = r.aufgabenZuSpaet === 1 ? " Eine offene Aufgabe zum Auszug ist dafür zu spät fällig – bitte prüfen." : r.aufgabenZuSpaet > 1 ? ` ${r.aufgabenZuSpaet} offene Aufgaben zum Auszug sind dafür zu spät fällig – bitte prüfen.` : "";
    return `Bestätigt. ${r.hinweis}${spaet}`;
  });
}

export async function nimmKuendigungZurueckAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((a) => nimmKuendigungZurueck(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))), (r) => {
    const teile = [
      r.hinweis,
      r.offeneAufgaben > 0 ? (r.offeneAufgaben === 1 ? "Eine offene Aufgabe zum Auszug bleibt bestehen – bitte prüfen." : `${r.offeneAufgaben} offene Aufgaben zum Auszug bleiben bestehen – bitte prüfen.`) : null,
    ].filter(Boolean);
    return teile.length > 0 ? `Zurückgenommen. ${teile.join(" ")}` : undefined;
  });
}

export async function erzeugeKuendigungsbestaetigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => erzeugeKuendigungsbestaetigung(a, text(daten, "id"), formularDaten(daten), einsetzerAusFormular(a, daten))));
}

export async function legeAuszugAufgabenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const { aufgaben } = formularDaten(daten) as { aufgaben?: Record<string, string>[] };
  const gewaehlt = (aufgaben ?? []).filter((x) => x.an === "ja").map(({ schritt, faelligAm }) => ({ schritt, faelligAm }));
  return ergebnisMitHinweis(await fuehreAus((a) => legeAuszugAufgabenAn(a, text(daten, "mietverhaeltnisId"), { aufgaben: gewaehlt })), (r) =>
    `${r.angelegt === 1 ? "1 Aufgabe angelegt" : `${r.angelegt} Aufgaben angelegt`}${r.uebersprungen > 0 ? `, ${r.uebersprungen} gab es schon` : ""}`,
  );
}
