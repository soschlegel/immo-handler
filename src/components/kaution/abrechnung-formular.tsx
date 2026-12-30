"use client";

// „Kaution abrechnen“ (Paket „kaution“): geführter Weg am beendeten bzw. endenden Mietverhältnis. Schritt 1: Zinsen,
// Einbehalte (vorgeschlagen aus dem Mietkonto: offene Miete und offene Nachzahlungen; Mängel aus dem Auszugsprotokoll
// nur als Erinnerung ohne Betrag; vorläufiger Einbehalt für die ausstehende Nebenkostenabrechnung mit freiem Betrag),
// Bankverbindung des Mieters (nur für das Schreiben), Rückzahlung. Schritt 2: Übersicht mit Rückfrage zu den Buchungen,
// dann „Abrechnung erstellen“ (Dienst `rechneKautionAb`: Bewegungen, Buchungen, Schreiben als PDF, Status).

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { rechneKautionAbAktion } from "@/app/(app)/mietverhaeltnisse/kaution-aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { useUnterschrift } from "@/components/unterschrift/haken";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import { centZuEingabe, euroText, leseEuro } from "@/lib/geld";
import { EINBEHALT_GRUENDE, GRUND_TEXT, type EinbehaltGrund } from "@/lib/kaution/regeln";
import { KAUTION_VORLAGE } from "@/lib/kaution/schreiben";
import { vorDemAuszug } from "@/lib/kaution/zeitpunkt";
import { monatText } from "@/lib/mietkonto/stufen";

const MIT_BUCHUNG: Partial<Record<EinbehaltGrund, string>> = { MIETE: "Miete", NEBENKOSTEN: "Nebenkosten-Abrechnung", SCHADEN: "Sonstige (steuerrelevant; bitte prüfen)" };

interface Zeile {
  schluessel: string;
  aktiv: boolean;
  grund: EinbehaltGrund;
  betrag: string;
  text: string;
  buchung: boolean;
}

export interface AbrechnungsVorschlaege {
  mieteCent: number;
  mieteMonate: string[];
  nachzahlungen: { abrechnungId: string; jahr: number | null; offenCent: number }[];
  maengel: { raum: string; beschreibung: string | null }[];
  auszugAbgeschlossen: boolean;
  /** Paket „schreiben“: Ende und Rückgabe („JJJJ-MM-TT“) für den Hinweis „vor dem Auszug“ */
  ende: string | null;
  rueckgabe: string | null;
  /** Kaution auf einem Sparbuch/Kautionskonto, aber noch keine Zinsgutschrift erfasst */
  zinsenFehlen: boolean;
  /** Hinweis zur Anschrift nach Auszug (`empfaengerAnschrift`) */
  anschriftHinweis: string | null;
}

const alsTag = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null);

const monatAus = (s: string) => (/^\d{4}-\d{2}$/.test(s) ? monatText(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1) : "Übertrag");

function startZeilen(v: AbrechnungsVorschlaege): Zeile[] {
  const z: Zeile[] = [];
  if (v.mieteCent > 0) z.push({ schluessel: "miete", aktiv: true, grund: "MIETE", betrag: centZuEingabe(v.mieteCent), text: v.mieteMonate.map(monatAus).join(", "), buchung: true });
  for (const n of v.nachzahlungen) {
    z.push({ schluessel: `nk-${n.abrechnungId}`, aktiv: true, grund: "NEBENKOSTEN", betrag: centZuEingabe(n.offenCent), text: n.jahr ? `Betriebskosten ${n.jahr}` : "", buchung: true });
  }
  z.push({ schluessel: "ausstehend", aktiv: false, grund: "NK_AUSSTEHEND", betrag: "", text: "", buchung: false });
  z.push({ schluessel: "schaden", aktiv: false, grund: "SCHADEN", betrag: "", text: v.maengel.map((m) => `${m.raum}${m.beschreibung ? `: ${m.beschreibung}` : ""}`).join("; ").slice(0, 500), buchung: true });
  return z;
}

/** Formularseite „Kaution abrechnen“ (zwei Schritte: Angaben, Übersicht). */
export function KautionsabrechnungFormular({
  kopf,
  mietverhaeltnisId,
  mieter,
  heute,
  guthabenCent,
  abgerechnet,
  vorschlaege,
  unterschrift,
}: {
  kopf: FormularSeiteKopf;
  mietverhaeltnisId: string;
  mieter: string;
  /** „JJJJ-MM-TT“ */
  heute: string;
  guthabenCent: number;
  /** schon abgerechnet am … (Text) */
  abgerechnet: string | null;
  vorschlaege: AbrechnungsVorschlaege;
  unterschrift: UnterschriftWahl | null;
}) {
  const u = useUnterschrift(unterschrift, "KAUTIONSABRECHNUNG");
  const seite = useFormularSeite(kopf.zurueck);
  const [schritt, setSchritt] = useState<1 | 2>(1);
  const [datum, setDatum] = useState(heute);
  const [zinsen, setZinsen] = useState("");
  const [zeilen, setZeilen] = useState<Zeile[]>(() => startZeilen(vorschlaege));
  const [mieterKonto, setMieterKonto] = useState("");
  const [rueckzahlungAm, setRueckzahlungAm] = useState(heute);
  const [erfassen, setErfassen] = useState(true);
  const [vorAuszugOk, setVorAuszugOk] = useState(false);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();

  const setzeZeile = (i: number, teil: Partial<Zeile>) => setZeilen((z) => z.map((x, j) => (j === i ? { ...x, ...teil } : x)));

  const aktive = zeilen.filter((z) => z.aktiv);
  const zinsenCent = leseEuro(zinsen) ?? 0;
  const einbehaltCent = aktive.reduce((s, z) => s + (leseEuro(z.betrag) ?? 0), 0);
  const auszahlungCent = guthabenCent + zinsenCent - einbehaltCent;
  const buchungen = aktive.filter((z) => z.buchung && MIT_BUCHUNG[z.grund]);
  const datumTag = alsTag(datum);
  const vorAuszug = datumTag ? vorDemAuszug({ datum: datumTag, ende: alsTag(vorschlaege.ende), rueckgabe: alsTag(vorschlaege.rueckgabe) }) : false;

  const weiter = () => {
    const felder: Record<string, string> = {};
    if (zinsen && (leseEuro(zinsen) ?? -1) < 0) felder.zinsen = "Bitte einen Betrag angeben.";
    aktive.forEach((z) => {
      const c = leseEuro(z.betrag);
      if (c === null || c <= 0) felder[`zeile-${z.schluessel}`] = "Bitte den Betrag angeben oder den Einbehalt abwählen.";
    });
    if (auszahlungCent < 0) felder.summe = "Die Einbehalte sind höher als das Guthaben der Kaution samt Zinsen.";
    if (vorAuszug && !vorAuszugOk) felder.vorAuszug = "Bitte bestätigen oder ein Datum nach dem Auszug wählen.";
    if (Object.keys(felder).length) {
      setFehler({ meldung: "Bitte die markierten Angaben prüfen.", felder });
      return;
    }
    setFehler(null);
    setSchritt(2);
  };

  const erstellen = () =>
    starte(async () => {
      const r = await rechneKautionAbAktion(mietverhaeltnisId, {
        datum,
        zinsen,
        zinsenDatum: datum,
        einbehalte: aktive.map((z) => ({ grund: z.grund, betrag: z.betrag, text: z.text, buchungAnlegen: z.buchung && MIT_BUCHUNG[z.grund] ? "ja" : "nein" })),
        mieterKonto,
        rueckzahlungAm: auszahlungCent > 0 ? rueckzahlungAm : "",
        rueckzahlungErfassen: erfassen && auszahlungCent > 0 ? "ja" : "nein",
        vorAuszug: vorAuszug && vorAuszugOk ? "ja" : "nein",
        ...u.werte,
      });
      if (!r.ok) {
        setFehler({ meldung: r.meldung || "Bitte die Angaben prüfen.", felder: r.feldFehler });
        setSchritt(1);
        return;
      }
      zeigeRueckmeldung("Abrechnung erstellt");
      seite.fertig();
    });

  return (
    <FormularSeitenRahmen
      {...kopf}
      beschreibung={`für ${mieter}. Das Schreiben „Abrechnung der Mietkaution“ ist ein Muster ohne Rechtsberatung (Mustertext ${KAUTION_VORLAGE.version}, Stand ${KAUTION_VORLAGE.stand}).${abgerechnet ? ` Schon abgerechnet am ${abgerechnet}; neue Einbehalte kommen dazu.` : ""}`}
    >
        {fehler && <Meldung className="mb-3">{fehler.meldung}</Meldung>}
        {schritt === 1 ? (
          <form
            method="post"
            aria-label={kopf.titel}

            className="flex flex-col gap-6 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              weiter();
            }}
          >
            <FormularAbschnitt titel="Datum und Zinsen">
            <p>
              Guthaben der Kaution bisher: <strong className="tabular-nums">{euroText(guthabenCent)}</strong>
            </p>
            {vorschlaege.anschriftHinweis && <Meldung ton="hinweis">{vorschlaege.anschriftHinweis}</Meldung>}
            {vorAuszug && (
              <div className="flex flex-col gap-2" data-vor-auszug>
                <Meldung ton="hinweis">
                  Am Datum des Schreibens ist die Mietsache noch nicht zurückgegeben
                  {vorschlaege.ende ? ` (Mietende ${vorschlaege.ende.split("-").reverse().join(".")})` : ""}. Schäden, die sich erst bei der Rückgabe zeigen, kann diese
                  Abrechnung nicht berücksichtigen; das Schreiben nennt Ende und Rückgabe als bevorstehend und behält Ansprüche aus der Rückgabe vor.
                </Meldung>
                <label className="flex items-start gap-2.5">
                  <input type="checkbox" className="mt-0.5 size-4 accent-akzent" checked={vorAuszugOk} onChange={(e) => setVorAuszugOk(e.target.checked)} />
                  <span>Trotzdem schon vor dem Auszug abrechnen</span>
                </label>
                {fehler?.felder.vorAuszug && <p className="text-xs text-fehler">{fehler.felder.vorAuszug}</p>}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Formularfeld id="ka-datum" beschriftung="Datum des Schreibens" pflicht>
                <Eingabefeld id="ka-datum" type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
              </Formularfeld>
              <Formularfeld
                id="ka-zinsen"
                beschriftung="Zinsen bis heute (noch nicht erfasst)"
                hinweis={
                  vorschlaege.zinsenFehlen
                    ? "Die Kaution liegt auf einem Sparbuch oder Kautionskonto, Zinsen sind noch nicht erfasst. Sie stehen dem Mieter zu und erhöhen die Kaution."
                    : "Stehen dem Mieter zu und erhöhen die Kaution."
                }
                fehler={fehler?.felder.zinsen}
              >
                <Eingabefeld id="ka-zinsen" inputMode="decimal" placeholder="0,00" value={zinsen} onChange={(e) => setZinsen(e.target.value)} />
              </Formularfeld>
            </div>

            </FormularAbschnitt>
            <FormularAbschnitt titel="Einbehalte">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Einbehalte</legend>
              {vorschlaege.maengel.length > 0 && (
                <Meldung ton="hinweis">
                  Mängel laut Auszugsprotokoll (als Erinnerung; die App schätzt keinen Betrag):{" "}
                  {vorschlaege.maengel.map((m) => `${m.raum}${m.beschreibung ? ` – ${m.beschreibung}` : ""}`).join("; ")}
                </Meldung>
              )}
              {!vorschlaege.auszugAbgeschlossen && <p className="text-xs text-gedaempft">Ein abgeschlossenes Auszugsprotokoll gibt es noch nicht.</p>}
              {zeilen.map((z, i) => (
                <div key={z.schluessel} className="rounded-lg border border-rand p-3" data-einbehalt={z.grund}>
                  <label className="flex items-start gap-2.5">
                    <input type="checkbox" className="mt-0.5 size-4 accent-akzent" checked={z.aktiv} onChange={(e) => setzeZeile(i, { aktiv: e.target.checked })} />
                    <span className="font-medium">
                      {GRUND_TEXT[z.grund]}
                      {z.grund === "NK_AUSSTEHEND" && <span className="block text-xs font-normal text-gedaempft">Angemessener Betrag für die noch ausstehende Abrechnung – bitte prüfen.</span>}
                    </span>
                  </label>
                  {z.aktiv && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr]">
                      {z.schluessel.startsWith("weitere") && (
                        <Formularfeld id={`ka-g-${z.schluessel}`} beschriftung="Grund" className="sm:col-span-2">
                          <Auswahl
                            id={`ka-g-${z.schluessel}`}
                            name={`grund-${z.schluessel}`}
                            optionen={EINBEHALT_GRUENDE.map((g) => ({ wert: g, text: GRUND_TEXT[g] }))}
                            value={z.grund}
                            onChange={(e) => setzeZeile(i, { grund: e.target.value as EinbehaltGrund })}
                          />
                        </Formularfeld>
                      )}
                      <Formularfeld id={`ka-b-${z.schluessel}`} beschriftung="Betrag" pflicht fehler={fehler?.felder[`zeile-${z.schluessel}`]}>
                        <Eingabefeld id={`ka-b-${z.schluessel}`} inputMode="decimal" value={z.betrag} onChange={(e) => setzeZeile(i, { betrag: e.target.value })} />
                      </Formularfeld>
                      <Formularfeld id={`ka-t-${z.schluessel}`} beschriftung="Text im Schreiben">
                        <Eingabefeld id={`ka-t-${z.schluessel}`} value={z.text} onChange={(e) => setzeZeile(i, { text: e.target.value })} />
                      </Formularfeld>
                      {MIT_BUCHUNG[z.grund] && (
                        <label className="flex items-start gap-2.5 sm:col-span-2">
                          <input type="checkbox" className="mt-0.5 size-4 accent-akzent" checked={z.buchung} onChange={(e) => setzeZeile(i, { buchung: e.target.checked })} />
                          <span>Zugleich als Einnahme „{MIT_BUCHUNG[z.grund]}“ am Mietverhältnis buchen</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <Button
                variante="geist"
                groesse="klein"
                className="self-start"
                onClick={() => setZeilen((z) => [...z, { schluessel: `weitere-${z.length}`, aktiv: true, grund: "SONSTIGES", betrag: "", text: "", buchung: false }])}
              >
                <Plus aria-hidden />
                Weiteren Einbehalt
              </Button>
            </fieldset>
            </FormularAbschnitt>
            <FormularAbschnitt titel="Rückzahlung">
            <fieldset className="felder-raster">
              <legend className="sr-only">Rückzahlung</legend>
              <Formularfeld id="ka-konto" beschriftung="Bankverbindung des Mieters" hinweis="Nur für das Schreiben; wird nicht gespeichert." className="sm:col-span-2">
                <Eingabefeld id="ka-konto" value={mieterKonto} placeholder="z. B. DE12 3456 …" onChange={(e) => setMieterKonto(e.target.value)} />
              </Formularfeld>
              <Formularfeld id="ka-rz" beschriftung="Überweisung am">
                <Eingabefeld id="ka-rz" type="date" value={rueckzahlungAm} onChange={(e) => setRueckzahlungAm(e.target.value)} />
              </Formularfeld>
              <label className="flex items-start gap-2.5 self-end pb-2">
                <input type="checkbox" className="mt-0.5 size-4 accent-akzent" checked={erfassen} onChange={(e) => setErfassen(e.target.checked)} />
                <span>Rückzahlung gleich als Bewegung erfassen</span>
              </label>
            </fieldset>
            </FormularAbschnitt>
            {fehler?.felder.summe && <Meldung>{fehler.felder.summe}</Meldung>}
            <div className="formular-knoepfe flex justify-end gap-2">
              <Button variante="sekundaer" onClick={seite.abbrechen}>
                Abbrechen
              </Button>
              <Button type="submit">Weiter</Button>
            </div>
          </form>
        ) : (
          <form
            method="post"
            aria-label={kopf.titel}
            className="flex flex-col gap-4 text-sm"
            data-kautionsabrechnung
            onSubmit={(e) => {
              e.preventDefault();
              erstellen();
            }}
          >
            <FormularAbschnitt titel="Übersicht">
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
              <dt>Guthaben bisher</dt>
              <dd className="text-right">{euroText(guthabenCent)}</dd>
              {zinsenCent > 0 && (
                <>
                  <dt>Zinsen</dt>
                  <dd className="text-right">{euroText(zinsenCent)}</dd>
                </>
              )}
              {aktive.map((z) => (
                <span key={z.schluessel} className="contents">
                  <dt>
                    Einbehalt: {GRUND_TEXT[z.grund]}
                    {z.text && ` (${z.text})`}
                  </dt>
                  <dd className="text-right">{euroText(-(leseEuro(z.betrag) ?? 0))}</dd>
                </span>
              ))}
              <dt className="font-semibold">Auszuzahlen</dt>
              <dd className="text-right font-semibold" data-auszahlung>
                {euroText(auszahlungCent)}
              </dd>
            </dl>
            {buchungen.length > 0 ? (
              <Meldung ton="hinweis">
                Dabei entstehen {buchungen.length === 1 ? "diese Buchung" : "diese Buchungen"} am Mietverhältnis (Einnahme, Hinweis „Verrechnung mit der Kaution“):{" "}
                {buchungen.map((z) => `${MIT_BUCHUNG[z.grund]} ${euroText(leseEuro(z.betrag) ?? 0)}`).join("; ")}. Miete und Nebenkosten-Abrechnung gleichen das
                Mietkonto aus.
              </Meldung>
            ) : (
              <p className="text-gedaempft">Es entstehen keine Buchungen; die Kaution selbst ist kein Mietertrag.</p>
            )}
            <p className="text-gedaempft">
              Das Schreiben wird als Dokument am Mietverhältnis abgelegt (nicht für Mieter freigegeben).
              {auszahlungCent > 0 && erfassen && " Die Rückzahlung wird als Bewegung erfasst."}
            </p>
            {u.haken}
            </FormularAbschnitt>
            <div className="formular-knoepfe flex justify-end gap-2">
              <Button variante="geist" onClick={() => setSchritt(1)}>
                Zurück
              </Button>
              <Button type="submit" disabled={laeuft}>
                {laeuft ? "Bitte warten …" : "Abrechnung erstellen"}
              </Button>
            </div>
          </form>
        )}
    </FormularSeitenRahmen>
  );
}
