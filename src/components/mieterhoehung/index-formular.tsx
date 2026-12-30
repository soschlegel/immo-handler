"use client";

// Formularseite „Indexanpassung prüfen“ (§ 557b BGB, Paket „mieterhoehung“): neuer Indexstand, Rechenweg beim Tippen (dieselben
// Regeln wie der Dienst, src/lib/mieterhoehung/indexmiete.ts), „PDF erzeugen“ legt die Erklärung ab.

import { useState } from "react";
import { erstelleIndexerklaerungAktion } from "@/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { Textbereich } from "@/components/ui/textbereich";
import { useUnterschrift } from "@/components/unterschrift/haken";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { HINWEIS_DAEMPFUNG, HINWEIS_VERKETTUNG, HINWEIS_ZWISCHENWERTE, indexFehler, indexRechenweg, indexStandText, indexZuFruehText, leseIndexwert, leseMonat, monatsText, rechneIndexmiete } from "@/lib/mieterhoehung/indexmiete";
import { endeEinwand, gebietHinweis } from "@/lib/mieterhoehung/regeln";
import { MIETERHOEHUNG_VORLAGE } from "@/lib/mieterhoehung/schreiben";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import { RechenwegListe } from "./rechenweg-liste";
import { DatumFelder, FormularFuss, useAbsenden, useDatumUndZugang } from "./schreiben-seite";
import { daempfungAus, gebietAus, indexStandAus, laufzeitAus, stufenAus, type ErhoehungsWerte } from "./werte";

export function IndexFormular({ kopf, werte, heute, hinweise, unterschrift }: { unterschrift: UnterschriftWahl | null; kopf: FormularSeiteKopf; werte: ErhoehungsWerte & { index: NonNullable<ErhoehungsWerte["index"]> }; heute: string; hinweise: string[] }) {
  const seite = useFormularSeite(kopf.zurueck);
  const d = useDatumUndZugang(heute);
  const { fehler, laeuft, sende } = useAbsenden(seite);
  const [monat, setMonat] = useState("");
  const [wert, setWert] = useState("");
  const [basisjahr, setBasisjahr] = useState(String(werte.index.basisjahr));
  /** Indexstände an den Jahrestagen, je Monat („JJJJ-MM-TT“) */
  const [zwischen, setZwischen] = useState<Record<string, string>>({});
  const [zusatz, setZusatz] = useState("");
  const u = useUnterschrift(unterschrift, "INDEXERKLAERUNG");

  const alt = indexStandAus(werte)!;
  const m = leseMonat(monat);
  const w = leseIndexwert(wert);
  const neu = m && w && /^\d{4}$/.test(basisjahr.trim()) ? { monat: m, wertZehntel: w, basisjahr: Number(basisjahr) } : null;
  const falsch = neu ? indexFehler(alt, neu) : null;
  const r =
    neu && !falsch && d.zugangTag
      ? rechneIndexmiete({
          stufen: stufenAus(werte),
          alt,
          neu,
          zugang: d.zugangTag,
          daempfung: daempfungAus(werte),
          zwischen: Object.entries(zwischen).flatMap(([monatIso, text]) => {
            const [z, wertZehntel] = [leseMonat(monatIso), leseIndexwert(text)];
            return z && wertZehntel ? [{ monat: z, wertZehntel }] : [];
          }),
        })
      : null;
  const ende = r ? endeEinwand(laufzeitAus(werte).ende, r.wirksamAb) : null;
  const gebiet = d.zugangTag && werte.daempfungAb ? gebietHinweis(gebietAus(werte), d.zugangTag) : null;
  const zwischenMonate = (r?.zwischenMonate ?? []).map((x) => ({ iso: datumZuEingabe(x), text: monatsText(x) }));
  const zwischenFehlen = r?.daempfung === "zwischenwerte-fehlen";

  return (
    <FormularSeitenRahmen
      {...kopf}
      breit
      beschreibung={`Anpassung der Miete nach dem Verbraucherpreisindex (§ 557b BGB). Den neuen Indexstand tragen Sie selbst ein; das Schreiben ist ein Muster ohne Rechtsberatung (Mustertext ${MIETERHOEHUNG_VORLAGE.version}, Stand ${MIETERHOEHUNG_VORLAGE.stand}). Dabei wird nichts verschickt.`}
    >
      <form
        method="post"
        aria-label={kopf.titel}
        className="flex flex-col gap-6 text-sm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          sende(
            () => erstelleIndexerklaerungAktion(werte.mietverhaeltnisId, { datum: d.datum, zugang: d.zugang, indexMonat: monat, indexWert: wert, indexBasisjahr: basisjahr, indexZwischenwerte: zwischenMonate.map((x) => ({ monat: x.iso, wert: zwischen[x.iso] ?? "" })), zusatz, ...u.werte }),
            "Indexerklärung erzeugt",
          );
        }}
      >
        {fehler && <Meldung>{fehler.meldung}</Meldung>}
        {hinweise.map((h) => (
          <Meldung key={h} ton="hinweis">
            {h}
          </Meldung>
        ))}
        <div className="formular-ergebnis">
          <FormularAbschnitt titel="Neuer Indexstand" beschreibung={`Die heutige Miete beruht auf dem Stand ${indexStandText(alt)}.`}>
            <div className="felder-raster">
              <Formularfeld id="ix-monat" beschriftung="Monat" pflicht fehler={falsch?.feld === "monat" ? falsch.text : fehler?.felder.indexMonat}>
                <Eingabefeld id="ix-monat" value={monat} placeholder="z. B. 05.2026" onChange={(e) => setMonat(e.target.value)} />
              </Formularfeld>
              <Formularfeld id="ix-wert" beschriftung="Verbraucherpreisindex" pflicht fehler={fehler?.felder.indexWert} hinweis="Für Deutschland, Statistisches Bundesamt; eine Nachkommastelle.">
                <Eingabefeld id="ix-wert" inputMode="decimal" value={wert} placeholder="z. B. 124,8" onChange={(e) => setWert(e.target.value)} />
              </Formularfeld>
              <Formularfeld id="ix-basis" beschriftung="Basisjahr (= 100)" pflicht fehler={falsch?.feld === "basisjahr" ? falsch.text : fehler?.felder.indexBasisjahr} className="col-span-full" hinweis="Beide Werte müssen aus derselben Reihe stammen; die App rechnet nicht um.">
                <Eingabefeld id="ix-basis" inputMode="numeric" value={basisjahr} onChange={(e) => setBasisjahr(e.target.value)} />
              </Formularfeld>
              <DatumFelder d={d} fehler={fehler} />
            </div>
            {zwischenMonate.length > 0 && (
              <fieldset className="mt-4 flex flex-col gap-3" data-testid="index-zwischenwerte">
                <legend className="font-medium">Indexstände an den Jahrestagen</legend>
                <p className="text-gedaempft">{HINWEIS_ZWISCHENWERTE}</p>
                <Meldung ton="hinweis">{HINWEIS_VERKETTUNG}</Meldung>
                <div className="felder-raster">
                  {zwischenMonate.map((x) => (
                    <Formularfeld key={x.iso} id={`ix-zw-${x.iso}`} beschriftung={x.text} pflicht fehler={zwischen[x.iso] && !leseIndexwert(zwischen[x.iso]) ? "Bitte einen Wert wie 121,5 angeben." : undefined}>
                      <Eingabefeld id={`ix-zw-${x.iso}`} inputMode="decimal" value={zwischen[x.iso] ?? ""} placeholder="z. B. 121,5" onChange={(e) => setZwischen((v) => ({ ...v, [x.iso]: e.target.value }))} />
                    </Formularfeld>
                  ))}
                </div>
                {fehler?.felder.indexZwischenwerte && zwischenFehlen && <p className="text-xs font-medium text-fehler">{fehler.felder.indexZwischenwerte}</p>}
              </fieldset>
            )}
          </FormularAbschnitt>

          <div className="ergebnis-spalte">
            <FormularAbschnitt titel="Ergebnis und Rechenweg">
              {zwischenFehlen ? (
                <p className="text-gedaempft">Mit den Indexständen an den Jahrestagen steht hier die neue Miete.</p>
              ) : !r ? (
                <p className="text-gedaempft">Nach Monat und Wert des neuen Indexstands steht hier die neue Miete.</p>
              ) : (
                <>
                  <p data-indexmiete>
                    Neue Kaltmiete: <strong className="tabular-nums">{euroText(r.neuCent)}</strong> statt {euroText(r.bisherCent)} (
                    {r.neuCent === r.bisherCent ? "unverändert" : `${euroText(Math.abs(r.neuCent - r.bisherCent))} ${r.neuCent > r.bisherCent ? "mehr" : "weniger"}`})
                  </p>
                  {r.neuCent < r.bisherCent && <Meldung ton="hinweis">Der Index ist gefallen: Nach der Rechnung sinkt die Miete. Auch eine Senkung wird erst mit einer Erklärung wirksam; der Mieter kann sie ebenfalls abgeben.</Meldung>}
                  {r.zuFrueh && <Meldung>{indexZuFruehText(r)}</Meldung>}
                  {ende && <Meldung>{ende}</Meldung>}
                  {r.spaetereStufe && <Meldung ton="hinweis">Ab {formatiereDatum(r.spaetereStufe)} ist schon eine Mietstufe eingetragen; bitte prüfen, ob sie danach noch stimmt.</Meldung>}
                  <RechenwegListe schritte={indexRechenweg(r, alt, neu!, d.zugangTag!)} />
                </>
              )}
              <Meldung ton="hinweis">{HINWEIS_DAEMPFUNG}</Meldung>
              {gebiet && <Meldung ton="hinweis">{gebiet}</Meldung>}
            </FormularAbschnitt>
          </div>

          <FormularAbschnitt titel="Schreiben">
            <Formularfeld id="ix-zusatz" beschriftung="Zusatztext (optional)" hinweis="Erscheint als eigener Absatz vor dem Schluss.">
              <Textbereich id="ix-zusatz" rows={2} value={zusatz} onChange={(e) => setZusatz(e.target.value)} />
            </Formularfeld>
            {u.haken}
            <p className="text-xs text-gedaempft">
              Das PDF liegt danach als Dokument am Mietverhältnis (nicht für Mieter freigegeben). Eine Zustimmung ist nicht nötig. Die Miete ändert sich in der App erst, wenn Sie nach dem Versand „Neue Miete übernehmen“ wählen.
            </p>
          </FormularAbschnitt>
        </div>
        <FormularFuss abbrechen={seite.abbrechen} laeuft={laeuft} gesperrt={!r || zwischenFehlen || r.zuFrueh || r.neuCent === r.bisherCent || ende !== null} text="PDF erzeugen" />
      </form>
    </FormularSeitenRahmen>
  );
}
