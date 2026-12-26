"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { SCHLUESSEL_KOSTENARTEN } from "@/lib/mietvertrag/angaben";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeFernablesung } from "@/server/dienste/fernablesung";
import { setzeUmlagevorgabe } from "@/server/dienste/umlagevorgabe";
import { aendereWohnobjekt, legeHausAn, legeWohnobjektAn, listeWohnobjekte, loescheWohnobjekt } from "@/server/dienste/wohnobjekte";

/** Hinweis bei gleichem Namen (Paket „schnell“); wer danach erneut „Anlegen“ wählt, legt trotzdem an. */
const gleicherName = (name: string) => `Es gibt schon ein Wohnobjekt „${name}“. Noch einmal „Anlegen“ wählen, um trotzdem ein weiteres anzulegen.`;

export async function legeWohnobjektAnAktion(vorher: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  // Paket „schnell“: WEG bewusst wählen (im Formular ohne Vorgabe); REST und MCP bleiben unverändert.
  if (text(daten, "weg") === "") {
    return { status: "fehler", meldung: "Bitte die markierten Felder prüfen.", feldFehler: { weg: "Bitte „ja“ oder „nein“ wählen." } };
  }
  const name = text(daten, "name").trim();
  const bestaetigt = vorher.status === "fehler" && vorher.feldFehler?.name === gleicherName(name);
  if (name && !bestaetigt) {
    const vorhanden = await fuehreAus((akteur) => listeWohnobjekte(akteur, "alle"));
    if (vorhanden.ok && vorhanden.wert.some((o) => o.name.trim().toLowerCase() === name.toLowerCase())) {
      return { status: "fehler", meldung: "Bitte prüfen: Den Namen gibt es schon (kein Fehler, nur ein Hinweis).", feldFehler: { name: gleicherName(name) } };
    }
  }
  const a = await fuehreAus((akteur) => legeWohnobjektAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.id}`);
}

/** Selbstständiges Haus in einem Schritt; danach die Seite des Hauses. */
export async function legeHausAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeHausAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnungen/${a.wert.wohnung.id}`);
}

export async function aendereWohnobjektAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereWohnobjekt(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

/** Umlageschlüssel je Kostenart (Paket „bedingungen“); leere Kostenarten folgen der Grundregel. */
export async function setzeUmlagevorgabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const jeKostenart = SCHLUESSEL_KOSTENARTEN.map((nr) => ({ nr, schluessel: text(daten, `nr${nr}`) })).filter((x) => x.schluessel);
  const eingabe = text(daten, "entfernen") === "ja" ? null : { schluessel: text(daten, "schluessel"), jeKostenart };
  return ergebnis(await fuehreAus((akteur) => setzeUmlagevorgabe(akteur, text(daten, "id"), text(daten, "baseVersion"), eingabe)));
}

/** Paket „stichtage“: Prüfpunkt „Verbrauchserfassung fernablesbar?“ */
export async function setzeFernablesungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeFernablesung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheWohnobjektAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheWohnobjekt(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/wohnobjekte");
}
