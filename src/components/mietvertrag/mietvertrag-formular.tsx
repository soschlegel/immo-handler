"use client";

// Formular eines Mietvertragsentwurfs: Abschnitte, Prüfung und Warnungen live neben den Feldern, Zwischenspeichern,
// Vorschau des Vertragstexts (HTML) und „Vertrag erzeugen“ mit Rückfrage.

import { Eye, FileCheck2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { erzeugeMietvertragAktion, speichereMietvertragsentwurfAktion } from "@/app/(app)/mietvertraege/aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { ansichtZu } from "@/lib/datei-ansicht";
import { leseDatum } from "@/lib/datum";
import { werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { abweichungen } from "@/lib/mietvertrag/bedingungen";
import { feldName } from "@/lib/mietvertrag/feldnamen";
import { pruefeAngaben } from "@/lib/mietvertrag/pruefung";
import { schalteStrom } from "@/lib/mietvertrag/strom";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { istAlleinigerVermieter, mietvertragBildHindernis, type UnterschriftWahl } from "@/lib/unterschrift/arten";
import { useUnterschrift } from "@/components/unterschrift/haken";
import { AbschnittBetriebskosten } from "./abschnitt-betriebskosten";
import { AbschnittStrom } from "./abschnitt-strom";
import { AbschnittMiete, AbschnittMietzeit, AbschnittZahlungKaution } from "./abschnitte-miete";
import { AbschnittMietsache, AbschnittParteien } from "./abschnitte-parteien";
import { AbschnittAbschluss, AbschnittAnlagen, AbschnittZustand } from "./abschnitte-weiteres";
import { Kontext, mitWert, springeZuFeld, useFeldAusAdresse, type FeldMeldungen, type FormularKontext, type KontoVorschlag } from "./formular-felder";
import { merkeGeradeErzeugt, merkeWegInAnsicht } from "@/components/datei/rueckweg";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { useWaechter } from "@/components/formular/ungespeichert";
import { HaushaltsstromHinweis } from "./haushaltsstrom-hinweis";
import { VertragsVorschau } from "./vorschau";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeStyle: "short" });

export function MietvertragFormular({
  id,
  version: startVersion,
  angaben: start,
  heute,
  konten = [],
  schonUnterschrieben = false,
  bedingungen = null,
  haushaltsstrom = null,
  unterschrift: wahl = null,
  schluesselDerEinheit,
}: {
  id: string;
  version: number;
  angaben: Angaben;
  /** Heutiger Kalendertag „JJJJ-MM-TT“ (vom Server). */
  heute: string;
  /** Konten der Vermieter mit IBAN (Paket „eigentuemer“) */
  konten?: KontoVorschlag[];
  /** Paket „vertrag“: Am Mietverhältnis gibt es schon einen unterschriebenen Vertrag (Rückfrage warnt ausdrücklich). */
  schonUnterschrieben?: boolean;
  /** Paket „bedingungen“: Angaben, wie sie nach den Vertragsbedingungen der Neuvermietung stünden */
  bedingungen?: { neuvermietungId: string; angaben: Angaben } | null;
  /** Haushaltsstrom im Angebot; ohne den Schalter im Abschnitt „Strom der Wohnung“ enthält der Vertrag dafür keine Regelung */
  haushaltsstrom?: { cent: number; abgezogen: boolean } | null;
  /** Paket „vertragpdf“: wessen Unterschriftsbild sich einsetzen ließe; null = kein Haken */
  unterschrift?: UnterschriftWahl | null;
  schluesselDerEinheit?: FormularKontext["schluesselDerEinheit"];
}) {
  const waechter = useWaechter();
  useFeldAusAdresse();
  const router = useRouter();
  const [a, setA] = useState(start);
  const [gespeichert, setGespeichert] = useState(() => JSON.stringify(start));
  const [version, setVersion] = useState(startVersion);
  const [serverFehler, setServerFehler] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState<{ ton: "fehler" | "hinweis"; text: string } | null>(null);
  const [zeigePflicht, setZeigePflicht] = useState(false);
  const vorschau = useFormularFenster("vertragsvorschau");
  const fehlende = useRef<HTMLDivElement>(null);
  const [rueckfrage, setRueckfrage] = useState(false);
  const [laeuft, starte] = useTransition();
  const geaendert = JSON.stringify(a) !== gespeichert;

  const gelesen = useMemo(() => werteAus(a), [a]);
  const hinweise = useMemo(() => pruefeAngaben(gelesen, { heute: leseDatum(heute)!, vollstaendig: true }), [gelesen, heute]);
  const offen = hinweise.filter((h) => h.stufe === "fehler");
  // Haken nur, wenn dieser Vertrag das Bild tragen darf; der Dienst prüft dasselbe noch einmal.
  const ohneBild = wahl && (istAlleinigerVermieter(a, wahl) ? mietvertragBildHindernis(gelesen.werte) : `im Vertrag nicht allein ${wahl.name} als Vermieter steht`);
  const unterschrift = useUnterschrift(ohneBild === null ? wahl : null, "MIETVERTRAG", {
    beschriftung: `Meine Unterschrift einsetzen (Unterschriftsbild von ${wahl?.name ?? ""})`,
    hinweis: [
      "Das hinterlegte Bild steht im Feld des Vermieters, das Feld des Mieters bleibt leer. Es ersetzt keine eigenhändige Unterschrift.",
      !a.abschluss.datum.trim() && "Als Datum steht der heutige Tag daneben.",
      a.sondervereinbarungen.trim() && "Steht in den Sondervereinbarungen eine feste Laufzeit, eine Staffel- oder eine Indexmiete, bitte selbst unterschreiben.",
    ].filter(Boolean).join(" "),
  });

  // Der Schalter für den Strom rechnet dessen Betrag in die Vorauszahlung hinein bzw. heraus.
  const stromCent = haushaltsstrom?.abgezogen ? haushaltsstrom.cent : null;
  const setze = useCallback((pfad: string, wert: unknown) => {
    setA((alt) => (pfad === "strom.aktiv" ? schalteStrom(alt, wert === true, stromCent) : mitWert(alt, pfad, wert)));
    setServerFehler((f) => {
      if (!(pfad in f)) return f;
      const { [pfad]: _, ...rest } = f;
      void _;
      return rest;
    });
  }, [stromCent]);

  const meldungen = useCallback(
    (pfad: string): FeldMeldungen => {
      const hier = hinweise.filter((h) => h.feld === pfad);
      // Fehlende Pflichtangaben erst nach einem Versuch zu erzeugen zeigen, alles andere sofort.
      const fehler = serverFehler[pfad] ?? hier.find((h) => h.stufe === "fehler" && (zeigePflicht || !h.pflicht))?.text;
      return { fehler, warnungen: hier.filter((h) => h.stufe === "warnung").map((h) => h.text) };
    },
    [hinweise, serverFehler, zeigePflicht],
  );

  const anders = useMemo(() => (bedingungen ? abweichungen(a, bedingungen.angaben) : []), [a, bedingungen]);
  const kontext: FormularKontext = useMemo(
    () => ({ a, setze, meldungen, gesperrt: laeuft, konten, abweichend: new Set(anders.map((x) => x.pfad)), schluesselDerEinheit }),
    [a, setze, meldungen, laeuft, konten, anders, schluesselDerEinheit],
  );

  // Warnung beim Verlassen mit ungespeicherten Änderungen.
  useEffect(() => {
    if (!geaendert) return;
    const warnen = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warnen);
    return () => window.removeEventListener("beforeunload", warnen);
  }, [geaendert]);

  /** Speichert und liefert die neue Version (oder null bei Fehler). */
  async function speichern(): Promise<number | null> {
    const json = JSON.stringify(a);
    const r = await speichereMietvertragsentwurfAktion(id, version, json);
    if (r.status === "gespeichert") {
      setVersion(r.version);
      setGespeichert(json);
      setMeldung({ ton: "hinweis", text: `Gespeichert um ${ZEIT.format(r.zeitpunkt)}.` });
      return r.version;
    }
    if (r.status === "fehler") {
      setServerFehler(r.feldFehler ?? {});
      setMeldung({ ton: "fehler", text: r.meldung });
    }
    return null;
  }

  function zwischenspeichern() {
    starte(async () => {
      await speichern();
    });
  }

  function erzeugen() {
    setRueckfrage(false);
    setZeigePflicht(true);
    starte(async () => {
      const v = geaendert ? await speichern() : version;
      if (v === null) return;
      const r = await erzeugeMietvertragAktion(id, v, schonUnterschrieben, haushaltsstrom?.cent ?? null, unterschrift.werte);
      if (r.status !== "erzeugt") {
        if (r.status === "fehler") {
          setServerFehler(r.feldFehler ?? {});
          setMeldung({ ton: "fehler", text: r.meldung });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }
      setGespeichert(JSON.stringify(a));
      // Paket „vertragrest“: Das PDF geht in der Dateiansicht auf. Ein neues Fenster würde der Browser hier sperren (nach dem Warten auf den Server
      // zählt der Klick nicht mehr). „Zurück“ führt zum Vertrag, oben bei „PDF öffnen“ und „Per E-Mail senden“.
      window.scrollTo({ top: 0 });
      // Am Handy bettet die Ansicht PDFs nicht ein; dort öffnet sie das gerade erzeugte von selbst (Paket „luecken“).
      const datei = `/api/dokumente/${r.dokumentId}/datei`;
      const ansicht = ansichtZu(datei)!;
      waechter.frage(() => {
        merkeWegInAnsicht();
        merkeGeradeErzeugt(datei);
        router.push(ansicht);
      });
    });
  }

  function erzeugenFragen() {
    setZeigePflicht(true);
    if (offen.length > 0) {
      setMeldung(null);
      // Erst nach dem Zeichnen: Beim ersten Versuch gibt es die Liste noch nicht.
      requestAnimationFrame(() => fehlende.current?.scrollIntoView({ block: "start" }));
      return;
    }
    unterschrift.leere();
    setRueckfrage(true);
  }

  return (
    <Kontext value={kontext}>
      <div className="flex flex-col gap-6 pb-24">
        {meldung && (
          <Meldung ton={meldung.ton} className="sticky top-2 z-10 shadow-karte">
            {meldung.text}
          </Meldung>
        )}
        {zeigePflicht && offen.length > 0 && (
          <div ref={fehlende} className="scroll-mt-20" data-testid="fehlende-angaben">
            <Meldung>
              {offen.length === 1 ? "Für den Vertrag fehlt noch eine Angabe:" : `Für den Vertrag fehlen noch ${offen.length} Angaben:`}
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {offen.map((h) => (
                  <li key={h.feld}>
                    <button type="button" className="rounded text-left underline underline-offset-2" onClick={() => springeZuFeld(h.feld)}>
                      {feldName(h.feld, a) ?? "Angabe im Formular"}
                    </button>
                    {!h.pflicht && <span className="font-normal"> – {h.text}</span>}
                  </li>
                ))}
              </ul>
            </Meldung>
          </div>
        )}
        {bedingungen && (
          <p className="text-sm text-gedaempft" data-testid="abweichungen">
            Vorbelegt aus den <Verweis imText href={`/neuvermietungen/${bedingungen.neuvermietungId}/bedingungen`}>Vertragsbedingungen der Neuvermietung</Verweis>.{" "}
            {anders.length === 0 ? "Der Vertrag stimmt mit ihnen überein." : `Anders als dort: ${anders.map((x) => x.text).join(", ")}.`}
          </p>
        )}
        {haushaltsstrom && <HaushaltsstromHinweis {...haushaltsstrom} geregelt={a.strom.aktiv} />}
        <AbschnittParteien />
        <AbschnittMietsache />
        <AbschnittMietzeit />
        <AbschnittMiete />
        <AbschnittBetriebskosten />
        <AbschnittStrom />
        <AbschnittZahlungKaution />
        <AbschnittZustand />
        <AbschnittAnlagen />
        <AbschnittAbschluss />
      </div>

      <div data-klebt-unten className="sticky bottom-0 z-10 -mx-4 border-t border-rand bg-flaeche/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-t-xl sm:border-x">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gedaempft" aria-live="polite">
            {laeuft ? "Bitte warten …" : geaendert ? "Ungespeicherte Änderungen" : "Alles gespeichert"}
            {offen.length > 0 && (
              <>
                {" · "}
                <button
                  type="button"
                  className="rounded underline underline-offset-2"
                  title={`Zum Feld „${feldName(offen[0].feld, a) ?? "nächste Angabe"}“`}
                  onClick={() => {
                    setZeigePflicht(true);
                    springeZuFeld(offen[0].feld);
                  }}
                >
                  {`${offen.length} Angabe${offen.length === 1 ? "" : "n"} offen`}
                </button>
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variante="sekundaer" groesse="klein" {...vorschau.knopf}>
              <Eye aria-hidden />
              Vorschau
            </Button>
            <Button variante="sekundaer" groesse="klein" onClick={zwischenspeichern} disabled={laeuft || !geaendert}>
              <Save aria-hidden />
              <span className="sm:hidden">Speichern</span>
              <span className="hidden sm:inline">Zwischenspeichern</span>
            </Button>
            <Button groesse="klein" variante="primaer" onClick={erzeugenFragen} disabled={laeuft}>
              <FileCheck2 aria-hidden />
              Vertrag erzeugen
            </Button>
          </div>
        </div>
      </div>

      {/* Paket „detailfeld“: neben dem Formular statt als großes Popup; ändert sich mit den Angaben. */}
      <FormularFenster
        fenster={vorschau}
        titel="Vorschau des Vertragstexts"
        beschreibung="So wird der Vertrag mit den aktuellen Angaben zusammengesetzt. Fehlende Angaben sind markiert."
      >
        {vorschau.offen && (
          <div className="pb-5">
            <VertragsVorschau vertrag={setzeVertrag(gelesen.werte)} />
          </div>
        )}
      </FormularFenster>

      <Dialog
        offen={rueckfrage}
        onSchliessen={() => setRueckfrage(false)}
        titel="Vertrag erzeugen?"
        className="max-w-lg"
      >
        <div className="space-y-3 text-sm">
          <p>
            Der Vertrag wird als PDF erzeugt und als Dokument „Mietvertrag“ am Mietverhältnis abgelegt. Danach lässt sich
            dieser Entwurf nicht mehr ändern; für Änderungen kopieren Sie ihn als neuen Entwurf. Danach öffnet sich das PDF.
          </p>
          {schonUnterschrieben && (
            <Meldung>
              Für dieses Mietverhältnis gibt es schon einen unterschriebenen Mietvertrag. Er bleibt unverändert; der neue
              Vertrag ersetzt ihn nicht von selbst und gilt erst, wenn er erneut unterschrieben ist.
            </Meldung>
          )}
          {haushaltsstrom && <HaushaltsstromHinweis {...haushaltsstrom} geregelt={a.strom.aktiv} />}
          {unterschrift.haken}
          {ohneBild && <p className="text-xs text-gedaempft">Ohne Unterschriftsbild, weil {ohneBild}. Bitte eigenhändig unterschreiben. <Verweis imText href="/hilfe#unterschriftsbild">Mehr dazu</Verweis></p>}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variante="sekundaer" onClick={() => setRueckfrage(false)}>Abbrechen</Button>
            <Button variante="primaer" onClick={erzeugen}>
              Vertrag erzeugen
            </Button>
          </div>
        </div>
      </Dialog>
    </Kontext>
  );
}
