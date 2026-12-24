"use server";

// Server Actions der Finanzen (Darlehen, Grundsteuer, Buchungen). Rechte prüfen die Dienste; der Ort kommt beim
// Anlegen aus dem Formular (`ort` bzw. versteckte Felder) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { BELEG_DATEI_FELD, MELDUNG_BELEG_VORHANDEN, aendereBuchungMitBeleg, legeBuchungMitBelegAn } from "@/server/dienste/beleg-buchung";
import { loescheBuchung, setzeVerteilungsRest } from "@/server/dienste/buchungen";
import { aendereAbschreibung, legeAbschreibungAn, loescheAbschreibung } from "@/server/dienste/abschreibungen";
import { erfasseAnfahrt } from "@/server/dienste/anfahrten";
import { setzeKilometersatz } from "@/server/dienste/kilometersatz";
import { legeSteuerberaterPdfAb } from "@/server/dienste/steuerberater";
import { setzeRuecklagenplan } from "@/server/dienste/ruecklagenplan";
import { setzeOhneAbschreibung } from "@/server/dienste/ohne-abschreibung";
import { aendereDarlehen, legeDarlehenAn, loescheDarlehen } from "@/server/dienste/darlehen";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { aendereGrundsteuer, legeGrundsteuerAn, loescheGrundsteuer } from "@/server/dienste/grundsteuer";
import { vorauszahlungsHinweise } from "@/server/dienste/versand-mietzeit";
import { dateienAus } from "@/server/formular-dateien";

export async function legeDarlehenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeDarlehenAn(akteur, formularDaten(daten))));
}

export async function aendereDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereDarlehen(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheDarlehen(akteur, text(daten, "id"))));
}

export async function legeGrundsteuerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeGrundsteuerAn(akteur, formularDaten(daten))));
}

export async function aendereGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereGrundsteuer(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheGrundsteuer(akteur, text(daten, "id"))));
}

// Paket „beleg“: mit einer Datei im Feld „belegDatei“ entsteht der Beleg in derselben Aktion (Dokument am Ort).
// Mehrere Fotos im Feld werden zu einem PDF (Paket „fotos“).
const belegDatei = (akteur: Akteur, daten: FormData) =>
  alsEineDatei(akteur, dateienAus(daten, BELEG_DATEI_FELD), { feld: BELEG_DATEI_FELD, titel: text(daten, "beschreibung") });

// Paket „kaution2“: dazu der Hinweis, wenn eine Vorauszahlung in eine schon versendete Abrechnung fällt.
const belegHinweis = (w: { vorhanden: boolean; hinweise: string[] }) => [...(w.vorhanden ? [MELDUNG_BELEG_VORHANDEN] : []), ...w.hinweise].join(" ") || undefined;
async function mitHinweisen<T extends { buchung: { id: string } }>(akteur: Akteur, w: T, vorher: string[] = []) {
  return { ...w, hinweise: (await vorauszahlungsHinweise(akteur, [w.buchung.id])).filter((h) => !vorher.includes(h)).map((h) => `Gespeichert. ${h}`) };
}

export async function legeBuchungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (akteur) => mitHinweisen(akteur, await legeBuchungMitBelegAn(akteur, formularDaten(daten), await belegDatei(akteur, daten)))),
    belegHinweis,
  );
}

export async function aendereBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (akteur) => {
      // nur, was durch das Ändern neu ist (eine schon bekannte Abweichung nicht bei jeder Beschreibung wiederholen)
      const vorher = await vorauszahlungsHinweise(akteur, [text(daten, "id")]);
      return mitHinweisen(akteur, await aendereBuchungMitBeleg(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten), await belegDatei(akteur, daten)), vorher);
    }),
    belegHinweis,
  );
}

export async function loescheBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheBuchung(akteur, text(daten, "id"))));
}

// Paket „steuer“: Abschreibungsreihen, geplante Zuführung zur Rücklage, „Rest in diesem Jahr ansetzen“

export async function legeAbschreibungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeAbschreibungAn(akteur, formularDaten(daten))));
}

export async function aendereAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereAbschreibung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheAbschreibung(akteur, text(daten, "id"))));
}

// Paket „steuer2“: Anfahrt an der Einheit, Kilometersatz je Jahr (Einstellungen › Steuer)

export async function erfasseAnfahrtAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const weitereEinheiten = daten.getAll("weitereEinheiten").filter((w): w is string => typeof w === "string" && w !== "");
  return ergebnisMitHinweis(
    await fuehreAus((akteur) =>
      erfasseAnfahrt(akteur, text(daten, "wohnungId"), {
        datum: text(daten, "datum"),
        grund: text(daten, "grund"),
        naeheres: text(daten, "naeheres"),
        entfernung: text(daten, "entfernung"),
        hinUndZurueck: text(daten, "hinUndZurueck"),
        entfernungSpeichern: daten.getAll("entfernungSpeichern").includes("ja"),
        weitereEinheiten,
      }),
    ),
    (r) =>
      `Gebucht: ${r.rechenweg}${r.buchungen.length > 1 ? `, aufgeteilt auf ${r.buchungen.length} Einheiten` : ""}${r.buchungen.some((b) => !b.steuerrelevant) ? " – selbst genutzt, daher nicht steuerrelevant" : ""}${r.hinweis ? `. ${r.hinweis}.` : ""}`,
  );
}

/** PDF „Für den Steuerberater“ am gewählten Wohnobjekt ablegen (nur Web-Sitzung, prüft der Dienst). */
export async function legeSteuerberaterPdfAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const wohnobjektId = text(daten, "wohnobjektId");
  if (!wohnobjektId) return { status: "fehler", meldung: "Bitte ein Objekt wählen.", feldFehler: { wohnobjektId: "Ablegen geht nur für ein einzelnes Objekt." } };
  const jahr = Number(text(daten, "jahr"));
  if (!Number.isInteger(jahr) || jahr < 1900 || jahr > 2200) return { status: "fehler", meldung: "Bitte ein Jahr wie 2025 angeben." };
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => legeSteuerberaterPdfAb(akteur, { jahr, wohnobjektId, eigentuemerId: text(daten, "eigentuemerId") || null })),
    () => "Abgelegt unter Dokumente am Objekt",
  );
}

export async function setzeKilometersatzAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeKilometersatz(akteur, formularDaten(daten))));
}

export async function setzeRuecklagenplanAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeRuecklagenplan(akteur, text(daten, "wohnungId"), text(daten, "baseVersion"), formularDaten(daten))));
}

// Paket „hinweise“: „Bewusst ohne Abschreibung“ an der Einheit (Abschnitt „Abschreibung (Gebäude)“ und Steuer-Report)
export async function setzeOhneAbschreibungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeOhneAbschreibung(akteur, text(daten, "wohnungId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function setzeVerteilungsRestAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const jahr = text(daten, "jahr");
  const bestaetigt = daten.getAll("verteilungBestaetigt").includes("ja");
  return ergebnis(await fuehreAus((akteur) => setzeVerteilungsRest(akteur, text(daten, "id"), text(daten, "baseVersion"), jahr ? Number(jahr) : null, bestaetigt)));
}
