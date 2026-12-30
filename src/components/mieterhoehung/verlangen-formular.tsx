"use client";

// Formularseite „Mieterhöhung prüfen“ (§ 558 BGB, Paket „mieterhoehung“): Ausgangswerte, Rechenweg und Grenzen rechnen beim
// Tippen mit denselben reinen Regeln wie der Dienst (src/lib/mieterhoehung/regeln.ts); „PDF erzeugen“ legt das Verlangen ab.

import { useState, type ComponentProps, type ReactNode } from "react";
import { erstelleVerlangenAktion } from "@/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { Textbereich } from "@/components/ui/textbereich";
import { Verweis } from "@/components/ui/verweis";
import { useUnterschrift } from "@/components/unterschrift/haken";
import { formatiereDatum } from "@/lib/datum";
import { centZuEingabe, euroText, leseEuro } from "@/lib/geld";
import { BEGRUENDUNG_TEXT, BEGRUENDUNGEN, type Begruendung } from "@/lib/mieterhoehung/arten";
import { einwaende, endeEinwand, FEHLT_TEXT, gebietHinweis, pruefeVergleichsmieterhoehung, rechenweg } from "@/lib/mieterhoehung/regeln";
import { flaecheText, MIETERHOEHUNG_VORLAGE } from "@/lib/mieterhoehung/schreiben";
import { mieteJeQmCent } from "@/lib/mietrecht/vergleichsmiete";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import { RechenwegListe } from "./rechenweg-liste";
import { DatumFelder, FormularFuss, useAbsenden, useDatumUndZugang } from "./schreiben-seite";
import { gebietAus, laufzeitAus, stufenAus, type ErhoehungsWerte } from "./werte";

const LEER = { anschrift: "", flaeche: "", mieteJeQm: "" };

/** Eingabe mit Knopf direkt daneben (am Handy darunter); nimmt die Eigenschaften von `Formularfeld` an. */
function EingabeMitKnopf({ knopf, ...feld }: ComponentProps<typeof Eingabefeld> & { knopf: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-32 flex-[1_1_8rem]">
        <Eingabefeld {...feld} />
      </div>
      {knopf}
    </div>
  );
}

export function VerlangenFormular({
  kopf,
  werte,
  heute,
  vergleichHref,
  einheitHref,
  hinweise,
  unterschrift,
}: {
  kopf: FormularSeiteKopf;
  werte: ErhoehungsWerte;
  heute: string;
  /** Formular „Vergleichsmiete eintragen“ am Ort der wirksamen Werte */
  vergleichHref: string;
  einheitHref: string;
  hinweise: string[];
  unterschrift: UnterschriftWahl | null;
}) {
  const seite = useFormularSeite(kopf.zurueck);
  const d = useDatumUndZugang(heute);
  const { fehler, laeuft, sende } = useAbsenden(seite);
  const [neueMiete, setNeueMiete] = useState("");
  const [begruendung, setBegruendung] = useState<Begruendung | "">(werte.begruendung ?? "");
  const [einordnung, setEinordnung] = useState("");
  const [qualifiziert, setQualifiziert] = useState("");
  const [wohnungen, setWohnungen] = useState([LEER, LEER, LEER]);
  const [zusatz, setZusatz] = useState("");
  const u = useUnterschrift(unterschrift, "MIETERHOEHUNG");

  const gebiet = gebietAus(werte);
  const r = d.zugangTag ? pruefeVergleichsmieterhoehung({ stufen: stufenAus(werte), zugang: d.zugangTag, flaecheHundertstelQm: werte.flaecheHundertstelQm, spanne: werte.spanne, gebiet }) : null;
  const neuCent = leseEuro(neueMiete);
  const einwand = r ? einwaende(r, neuCent) : [];
  const ende = r ? endeEinwand(laufzeitAus(werte).ende, r.wirksamAb) : null;
  const mitWohnungen = begruendung === "VERGLEICHSWOHNUNGEN";
  const fehlt = [
    ...(r?.fehlt.includes("wohnflaeche") ? [{ text: FEHLT_TEXT.wohnflaeche, href: einheitHref, link: "An der Einheit eintragen" }] : []),
    ...(r?.fehlt.includes("vergleichsmiete") ? [{ text: FEHLT_TEXT.vergleichsmiete, href: vergleichHref, link: "Vergleichsmiete eintragen" }] : []),
    ...(!r?.fehlt.includes("vergleichsmiete") && !werte.quelle ? [{ text: "die Quelle der Vergleichsmiete (für die Begründung)", href: vergleichHref, link: "Quelle eintragen" }] : []),
  ];
  const hoechst = r?.hoechstCent ?? r?.kappung.hoechstCent ?? null;
  const spielraum = r && hoechst !== null ? hoechst - r.bisherCent : 0;
  const qm = neuCent !== null && werte.flaecheHundertstelQm ? mieteJeQmCent(neuCent, werte.flaecheHundertstelQm) : null;
  const ueberWohnung = mitWohnungen && qm !== null && wohnungen.some((w) => (leseEuro(w.mieteJeQm) ?? Infinity) < qm);
  const setzeWohnung = (i: number, teil: Partial<typeof LEER>) => setWohnungen((alle) => alle.map((w, j) => (j === i ? { ...w, ...teil } : w)));

  return (
    <FormularSeitenRahmen
      {...kopf}
      breit
      beschreibung={`Erhöhung bis zur ortsüblichen Vergleichsmiete (§ 558 BGB). Die App rechnet nach den eingetragenen Werten; das Schreiben ist ein Muster ohne Rechtsberatung (Mustertext ${MIETERHOEHUNG_VORLAGE.version}, Stand ${MIETERHOEHUNG_VORLAGE.stand}). Sie verschickt nichts.`}
    >
      <form
        method="post"
        aria-label={kopf.titel}
        className="flex flex-col gap-6 text-sm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          sende(
            () =>
              erstelleVerlangenAktion(werte.mietverhaeltnisId, {
                datum: d.datum,
                zugang: d.zugang,
                neueMiete,
                begruendung,
                einordnung,
                qualifizierteAngaben: begruendung === "QUALIFIZIERTER_MIETSPIEGEL" ? "" : qualifiziert,
                ...(mitWohnungen ? { vergleichswohnungen: wohnungen } : {}),
                zusatz,
                ...u.werte,
              }),
            "Mieterhöhungsverlangen erzeugt",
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
          <FormularAbschnitt titel="Ausgangswerte">
            <div className="felder-raster">
              <DatumFelder d={d} fehler={fehler} />
            </div>
            {!r ? (
              <p className="text-gedaempft">Bitte einen Zugang angeben.</p>
            ) : (
              <p>
                Kaltmiete bisher <strong className="tabular-nums">{euroText(r.bisherCent)}</strong>
                {r.bisherQmCent !== null && werte.flaecheHundertstelQm && ` = ${euroText(r.bisherQmCent)} je m² bei ${flaecheText(werte.flaecheHundertstelQm)}`}
              </p>
            )}
            {fehlt.length > 0 && (
              <Meldung ton="hinweis">
                Es fehlt noch:
                <ul className="mt-1 list-disc pl-5" aria-label="Was fehlt">
                  {fehlt.map((f) => (
                    <li key={f.text}>
                      {f.text} –{" "}
                      <Verweis imText href={f.href}>{f.link}</Verweis>
                    </li>
                  ))}
                </ul>
              </Meldung>
            )}
          </FormularAbschnitt>

          {r && (
            <div className="ergebnis-spalte">
              <FormularAbschnitt titel="Ergebnis und Rechenweg">
                <p data-hoechstmiete>
                  {r.hoechstCent === null ? "Höchstens nach der Kappungsgrenze allein (ohne Prüfung der Vergleichsmiete): " : "Höchstmögliche neue Kaltmiete: "}
                  <strong className="tabular-nums">{euroText(hoechst!)}</strong>
                  {spielraum > 0 ? ` (${euroText(spielraum)} mehr als bisher)` : " – nach den eingetragenen Werten ist keine Erhöhung möglich"}
                </p>
                {r.zuFrueh && <Meldung>{einwand.find((x) => x.feld === "zugang")?.text}</Meldung>}
                {ende && <Meldung>{ende}</Meldung>}
                {gebietHinweis(gebiet, d.zugangTag!) && <Meldung ton="hinweis">{gebietHinweis(gebiet, d.zugangTag!)}</Meldung>}
                {r.spaetereStufe && <Meldung ton="hinweis">Ab {formatiereDatum(r.spaetereStufe)} ist schon eine Mietstufe eingetragen; bitte prüfen, ob sie danach noch stimmt.</Meldung>}
                <RechenwegListe schritte={rechenweg(r, d.zugangTag!)} />
              </FormularAbschnitt>
            </div>
          )}

          <FormularAbschnitt titel="Neue Miete und Begründung">
            <div className="felder-raster">
              <Formularfeld
                id="me-miete"
                beschriftung="Neue Kaltmiete im Monat"
                pflicht
                fehler={einwand.filter((x) => x.feld === "neueMiete").map((x) => x.text).join(" ") || fehler?.felder.neueMiete}
                hinweis={qm !== null ? `${euroText(qm)} je m²` : undefined}
                className="col-span-full"
              >
                <EingabeMitKnopf
                  id="me-miete"
                  inputMode="decimal"
                  value={neueMiete}
                  onChange={(e) => setNeueMiete(e.target.value)}
                  knopf={
                    spielraum > 0 && (
                      <Button variante="sekundaer" onClick={() => setNeueMiete(centZuEingabe(hoechst))}>
                        Höchstbetrag {euroText(hoechst!)} einsetzen
                      </Button>
                    )
                  }
                />
              </Formularfeld>
              <Formularfeld id="me-begruendung" beschriftung="Begründung mit" pflicht fehler={fehler?.felder.begruendung} className="col-span-full" hinweis="§ 558a Abs. 2 BGB">
                <Auswahl id="me-begruendung" leer="bitte wählen" optionen={BEGRUENDUNGEN.map((b) => ({ wert: b, text: BEGRUENDUNG_TEXT[b] }))} value={begruendung} onChange={(e) => setBegruendung(e.target.value as Begruendung | "")} />
              </Formularfeld>
            </div>
            {begruendung && !mitWohnungen && (
              <p className="text-gedaempft">
                Im Schreiben steht als Quelle: {werte.quelle ? `„${werte.quelle}“` : "noch keine"}.{" "}
                <Verweis imText href={vergleichHref}>Ändern</Verweis>
              </p>
            )}
            {mitWohnungen && (
              <fieldset className="flex flex-col gap-4">
                <legend className="mb-3 font-medium">Drei Vergleichswohnungen</legend>
                <p className="text-xs text-gedaempft">So genau, dass der Mieter sie ohne weitere Nachforschung findet (Straße, Hausnummer, Geschoss, Lage). Keine Namen von Mietern. Anschriften stehen nur im PDF.</p>
                {wohnungen.map((w, i) => {
                  const f = (feld: string) => fehler?.felder[`vergleichswohnungen.${i}.${feld}`];
                  return (
                    <div key={i} className="grid items-start gap-4 rounded-lg border border-rand p-3 @md:grid-cols-2 @xl:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem]" data-vergleichswohnung={i + 1}>
                      <Formularfeld id={`me-w${i}-a`} beschriftung={`Wohnung ${i + 1}: Anschrift und Lage`} pflicht fehler={f("anschrift")} className="@md:col-span-2 @xl:col-span-1">
                        <Eingabefeld id={`me-w${i}-a`} value={w.anschrift} placeholder="z. B. Rosenweg 4, 2. OG links, 12345 Musterstadt" onChange={(e) => setzeWohnung(i, { anschrift: e.target.value })} />
                      </Formularfeld>
                      <Formularfeld id={`me-w${i}-f`} beschriftung="Wohnfläche in m²" pflicht fehler={f("flaeche")}>
                        <Eingabefeld id={`me-w${i}-f`} inputMode="decimal" value={w.flaeche} onChange={(e) => setzeWohnung(i, { flaeche: e.target.value })} />
                      </Formularfeld>
                      <Formularfeld id={`me-w${i}-m`} beschriftung="Kaltmiete je m²" pflicht fehler={f("mieteJeQm")}>
                        <Eingabefeld id={`me-w${i}-m`} inputMode="decimal" value={w.mieteJeQm} onChange={(e) => setzeWohnung(i, { mieteJeQm: e.target.value })} />
                      </Formularfeld>
                    </div>
                  );
                })}
                {ueberWohnung && <Meldung ton="hinweis">Die neue Miete je m² liegt über der Miete mindestens einer benannten Wohnung; die Begründung trägt sie dann nicht in voller Höhe.</Meldung>}
              </fieldset>
            )}
            <Formularfeld id="me-einordnung" beschriftung="Einordnung der Wohnung (optional)" hinweis="Steht nach der Begründung im Schreiben, z. B. Baualter, Lage, Ausstattung und Feld des Mietspiegels.">
              <Textbereich id="me-einordnung" rows={3} value={einordnung} onChange={(e) => setEinordnung(e.target.value)} />
            </Formularfeld>
            {begruendung && begruendung !== "QUALIFIZIERTER_MIETSPIEGEL" && (
              <Formularfeld
                id="me-qualifiziert"
                beschriftung="Angaben aus einem qualifizierten Mietspiegel"
                hinweis="Gibt es für die Gemeinde einen qualifizierten Mietspiegel mit Angaben für diese Wohnung, müssen sie auch bei anderer Begründung im Verlangen stehen (§ 558a Abs. 3 BGB)."
              >
                <Textbereich id="me-qualifiziert" rows={2} value={qualifiziert} onChange={(e) => setQualifiziert(e.target.value)} />
              </Formularfeld>
            )}
            <Formularfeld id="me-zusatz" beschriftung="Zusatztext (optional)" hinweis="Erscheint als eigener Absatz vor dem Schluss.">
              <Textbereich id="me-zusatz" rows={2} value={zusatz} onChange={(e) => setZusatz(e.target.value)} />
            </Formularfeld>
            {u.haken}
            <p className="text-xs text-gedaempft">
              Das PDF liegt danach als Dokument am Mietverhältnis (nicht für Mieter freigegeben), mit einer vorbereiteten Zustimmungserklärung auf der letzten Seite. Die Miete ändert sich erst, wenn Sie die Zustimmung eintragen.
            </p>
          </FormularAbschnitt>
        </div>
        <FormularFuss abbrechen={seite.abbrechen} laeuft={laeuft} gesperrt={!r || einwand.length > 0 || ende !== null} text="PDF erzeugen" />
      </form>
    </FormularSeitenRahmen>
  );
}
