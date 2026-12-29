"use server";

// Server Actions der Interessenten (Paket „interessenten“). Rechte prüfen die Dienste.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { mieterAdresse } from "@/lib/mieter-image";
import { PHASEN, type InteressentPhase } from "@/lib/interessenten/arten";
import { STAND_TEXT } from "@/lib/interessenten/arten";
import { istZielStand } from "@/lib/interessenten/standwechsel";
import { EingabeFehler, RegelFehler, ZugriffsFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { aendereInteressent, hebeStandAn, legeInteressentAn, sageUebrigenAb, setzeInteressentStand } from "@/server/dienste/interessenten";
import { entsperreLink, erzeugeInteressentLink, erzeugeOffenenLink, neueLinkPin, widerrufeLink } from "@/server/dienste/interessenten-links";
import { loescheInteressent, loeschePruefdaten, setzeLoeschfrist } from "@/server/dienste/interessenten-loeschen";
import { erzeugeMietangebot, erzeugeVertragsentwurf, loescheInteressentSchreiben } from "@/server/dienste/interessenten-schreiben";
import { entferneInteressentNachweis, ladeKostenuebernahmeHoch } from "@/server/dienste/interessenten-nachweise";
import { einsetzerAusFormular } from "@/server/dienste/unterschrift-einsetzen";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { uebernimmAlsMieter } from "@/server/dienste/interessenten-uebernahme";
import { markiereGeprueft, uebernimmVorschlaege } from "@/server/dienste/interessenten-vorschlaege";
import { dateienAus, quelleAusInhalt } from "@/server/formular-dateien";

/** Ergebnis des Erzeugens: Der Link (Pfad mit Token) und seine PIN stehen nur in dieser einen Antwort. `basis`: Mieter-Adresse, null = diese Adresse. */
export type LinkErgebnis = AktionsErgebnis | { status: "link"; basis: string | null; pfad: string; laeuftAbAm: number; pin: string | null };
export type PinErgebnis = AktionsErgebnis | { status: "pin"; pin: string };

/** Ankreuzfelder über alle Werte lesen: Das versteckte „nein“ steht vorweg. */
function mitSchaltern(daten: FormData, namen: readonly string[]): Record<string, unknown> {
  return { ...formularDaten(daten), ...Object.fromEntries(namen.map((n) => [n, daten.getAll(n).includes("ja")])) };
}

/** Der Schalter fehlt, solange das Feld nicht zum Stand passt; dann bleibt der Wert unverändert. */
const mitAmt = (daten: FormData) => (daten.has("amtZahlt") ? mitSchaltern(daten, ["amtZahlt"]) : formularDaten(daten));

/**
 * Paket „gefuehrt“: Hat der Mensch im Dialog den Standwechsel bestätigt (Feld `standwechsel`), wechselt zuerst der Stand, über denselben Dienst wie „Stand
 * und Notiz“; danach läuft die eigentliche Aktion mit allen ihren Prüfungen. Scheitert sie, bleibt der neue Stand – er gibt wieder, was die Person will –,
 * und die Meldung sagt es.
 */
async function nachStandwechsel<T>(akteur: Akteur, daten: FormData, aktion: (baseVersion: string) => Promise<T>): Promise<T> {
  const ziel = text(daten, "standwechsel");
  if (!ziel) return aktion(text(daten, "baseVersion"));
  const { version, gewechselt } = await hebeStandAn(akteur, text(daten, "id"), text(daten, "baseVersion"), ziel);
  try {
    return await aktion(String(version));
  } catch (fehler) {
    if (!gewechselt || !istZielStand(ziel)) throw fehler;
    // Das Formular bekommt so den neuen Stand; der zweite Versuch wechselt nicht noch einmal.
    revalidatePath("/", "layout");
    const vorweg = `Der Stand ist jetzt „${STAND_TEXT[ziel]}“.`;
    if (fehler instanceof EingabeFehler) throw new EingabeFehler(fehler.feldFehler, `${vorweg} ${fehler.message}`);
    if (fehler instanceof ZugriffsFehler) throw new RegelFehler(`${vorweg} ${fehler.message}`);
    throw fehler;
  }
}

/** „Auswählen und übernehmen“ (Paket „gefuehrt“): Stand „ausgewählt“ nach Rückfrage, dann die Prüfmaske; angelegt wird erst dort. */
export async function waehleAusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const id = text(daten, "id");
  const a = await fuehreAus((akteur) => hebeStandAn(akteur, id, text(daten, "baseVersion"), "AUSGEWAEHLT"));
  if (!a.ok) return a.ergebnis;
  redirect(`/interessenten/${encodeURIComponent(id)}/uebernehmen`);
}

export async function legeInteressentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeInteressentAn(akteur, text(daten, "wohnungId"), mitAmt(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/interessenten/${a.wert.id}`);
}

export async function aendereInteressentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereInteressent(akteur, text(daten, "id"), text(daten, "baseVersion"), mitAmt(daten))));
}

export async function setzeStandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeInteressentStand(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function sageUebrigenAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => sageUebrigenAb(akteur, text(daten, "id"))), (w) => `${w.abgesagt} ${w.abgesagt === 1 ? "Interessent" : "Interessenten"} auf „abgesagt“ gesetzt. Bitte sagen Sie ihnen selbst Bescheid.`);
}

const SCHALTER = ["tiereErlaubt", "oeffentlicheStelle", "anschrift", "zimmer", "flaeche", "mitPin"] as const;

export async function erzeugeLinkAktion(_: LinkErgebnis, daten: FormData): Promise<LinkErgebnis> {
  const eingabe = mitSchaltern(daten, SCHALTER);
  const a = await fuehreAus((akteur) => {
    const wohnungId = text(daten, "wohnungId");
    if (wohnungId) return erzeugeOffenenLink(akteur, wohnungId, eingabe);
    const phase = text(daten, "phase");
    if (!(PHASEN as readonly string[]).includes(phase)) throw new EingabeFehler({ phase: "Diesen Zeitpunkt gibt es nicht." });
    return nachStandwechsel(akteur, daten, () => erzeugeInteressentLink(akteur, text(daten, "id"), phase as InteressentPhase, eingabe));
  });
  return a.ok ? { status: "link", basis: mieterAdresse(), pfad: a.wert.pfad, laeuftAbAm: a.wert.laeuftAbAm.getTime(), pin: a.wert.pin } : a.ergebnis;
}

export async function widerrufeLinkAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => widerrufeLink(akteur, text(daten, "id"))));
}

export async function entsperreLinkAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entsperreLink(akteur, text(daten, "id"))));
}

export async function neueLinkPinAktion(_: PinErgebnis, daten: FormData): Promise<PinErgebnis> {
  const a = await fuehreAus((akteur) => neueLinkPin(akteur, text(daten, "id")));
  return a.ok ? { status: "pin", pin: a.wert.pin } : a.ergebnis;
}

export async function uebernimmVorschlaegeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const schluessel = daten.getAll("vorschlag").filter((w): w is string => typeof w === "string");
  return ergebnis(await fuehreAus((akteur) => uebernimmVorschlaege(akteur, text(daten, "id"), text(daten, "gezeigt"), schluessel)));
}

export async function markiereGeprueftAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => markiereGeprueft(akteur, text(daten, "id"))));
}

export async function setzeLoeschfristAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeLoeschfrist(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loeschePruefdatenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loeschePruefdaten(akteur, text(daten, "id"))));
}

export async function loescheInteressentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheInteressent(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(a.wert.neuvermietungId ? `/neuvermietungen/${a.wert.neuvermietungId}` : "/interessenten");
}

export async function erzeugeMietangebotAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => nachStandwechsel(akteur, daten, () => erzeugeMietangebot(akteur, text(daten, "id"), formularDaten(daten), einsetzerAusFormular(akteur, daten)))));
}

export async function erzeugeVertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => nachStandwechsel(akteur, daten, (baseVersion) => erzeugeVertragsentwurf(akteur, text(daten, "id"), { ...formularDaten(daten), baseVersion }))));
}

export async function loescheSchreibenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheInteressentSchreiben(akteur, text(daten, "id"), text(daten, "schreibenId"))));
}

/** Bescheid der Kostenübernahme (Paket „nachweis“): ein PDF, ein Foto oder mehrere Fotos, die zu einem PDF werden. */
export async function ladeBescheidHochAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => {
      const quellen = dateienAus(daten, "datei");
      const eine = quellen.length > 1 ? await alsEineDatei(akteur, quellen, { titel: "Kostenübernahme" }) : null;
      await nachStandwechsel(akteur, daten, () => ladeKostenuebernahmeHoch(akteur, text(daten, "id"), eine ? [quelleAusInhalt(eine)] : quellen));
    }),
  );
}

export async function entferneNachweisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneInteressentNachweis(akteur, text(daten, "id"), text(daten, "nachweisId"))));
}

export async function uebernimmAlsMieterAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = mitSchaltern(daten, ["wgbAufgabe"]);
  const a = await fuehreAus((akteur) => uebernimmAlsMieter(akteur, text(daten, "id"), text(daten, "baseVersion"), eingabe));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietverhaeltnisse/${a.wert.mietverhaeltnisId}`);
}
