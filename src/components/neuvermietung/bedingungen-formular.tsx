"use client";

// Vertragsbedingungen einer Neuvermietung (Paket „bedingungen“): dieselben Abschnitte und dieselbe Prüfung wie im Formular des Mietvertrags,
// ohne Parteien, Anschrift und Beträge aus dem Angebot. Speichern bleibt auf der Seite; die Vorschau zeigt den Entwurf mit den heutigen Angaben.

import { ArrowRight, Eye, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { speichereVertragsbedingungenAktion } from "@/app/(app)/neuvermietungen/aktionen";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { useWaechter } from "@/components/formular/ungespeichert";
import { AbschnittBetriebskosten } from "@/components/mietvertrag/abschnitt-betriebskosten";
import { AbschnittStrom } from "@/components/mietvertrag/abschnitt-strom";
import { AbschnittMiete, AbschnittMietzeit, AbschnittZahlungKaution } from "@/components/mietvertrag/abschnitte-miete";
import { AbschnittMietsache } from "@/components/mietvertrag/abschnitte-parteien";
import { AbschnittAnlagen, AbschnittZustand } from "@/components/mietvertrag/abschnitte-weiteres";
import { Kontext, mitWert, useFeldAusAdresse, type FeldMeldungen, type FormularKontext, type KontoVorschlag } from "@/components/mietvertrag/formular-felder";
import { HaushaltsstromHinweis } from "@/components/mietvertrag/haushaltsstrom-hinweis";
import { VertragsVorschau } from "@/components/mietvertrag/vorschau";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { leseDatum } from "@/lib/datum";
import { werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { pruefeAngaben } from "@/lib/mietvertrag/pruefung";
import { schalteStrom } from "@/lib/mietvertrag/strom";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeStyle: "short" });

export function BedingungenFormular({
  id,
  version: startVersion,
  angaben: start,
  gespeichert: schonGespeichert,
  bearbeiten,
  heute,
  konten,
  sonstige,
  haushaltsstromCent,
  schluesselDerEinheit,
  weiter = null,
}: {
  id: string;
  version: number;
  angaben: Angaben;
  /** false: Die Vorgaben sind noch nicht gespeichert und gelten erst danach */
  gespeichert: boolean;
  /** false: abgeschlossene Neuvermietung, nur lesbar */
  bearbeiten: boolean;
  /** „JJJJ-MM-TT“ vom Server */
  heute: string;
  konten: KontoVorschlag[];
  sonstige: FormularKontext["sonstige"];
  /** Haushaltsstrom im Angebot */
  haushaltsstromCent: number | null;
  schluesselDerEinheit: FormularKontext["schluesselDerEinheit"];
  /** Seite, von der man kam (Schrittleiste, Paket „gefuehrt“): Speichern führt dorthin zurück */
  weiter?: string | null;
}) {
  const router = useRouter();
  useFeldAusAdresse();
  const waechter = useWaechter();
  const [a, setA] = useState(start);
  const [stand, setStand] = useState(() => (schonGespeichert ? JSON.stringify(start) : null));
  const [version, setVersion] = useState(startVersion);
  const [serverFehler, setServerFehler] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState<{ ton: "fehler" | "hinweis"; text: string } | null>(null);
  const [laeuft, starte] = useTransition();
  const vorschau = useFormularFenster("vertragsvorschau");
  const geaendert = JSON.stringify(a) !== (stand ?? JSON.stringify(start));

  const gelesen = useMemo(() => werteAus(a), [a]);
  // Ohne Pflichtangaben: Was noch nicht feststeht, darf offen bleiben und steht dann als offen im Entwurf.
  const hinweise = useMemo(() => pruefeAngaben(gelesen, { heute: leseDatum(heute)! }), [gelesen, heute]);

  const setze = useCallback((pfad: string, wert: unknown) => {
    setA((alt) => (pfad === "strom.aktiv" ? schalteStrom(alt, wert === true, haushaltsstromCent) : mitWert(alt, pfad, wert)));
    setServerFehler({});
  }, [haushaltsstromCent]);
  const meldungen = useCallback(
    (pfad: string): FeldMeldungen => {
      const hier = hinweise.filter((h) => h.feld === pfad);
      return { fehler: serverFehler[pfad] ?? hier.find((h) => h.stufe === "fehler")?.text, warnungen: hier.filter((h) => h.stufe === "warnung").map((h) => h.text) };
    },
    [hinweise, serverFehler],
  );
  const heizungImAngebot = a.betriebskosten.heizBetrag.trim() ? "GETRENNT" : "IN_BETRIEBSKOSTEN";
  const kontext: FormularKontext = useMemo(() => ({ a, setze, meldungen, gesperrt: laeuft || !bearbeiten, konten, bedingungen: true, heizungImAngebot, sonstige, schluesselDerEinheit }), [a, setze, meldungen, laeuft, bearbeiten, konten, heizungImAngebot, sonstige, schluesselDerEinheit]);

  useEffect(() => {
    waechter.melde(geaendert, "Vertragsbedingungen");
    return () => waechter.melde(false);
  }, [geaendert, waechter]);

  function speichern() {
    const json = JSON.stringify(a);
    starte(async () => {
      const r = await speichereVertragsbedingungenAktion(id, version, json);
      if (r.status === "gespeichert") {
        setVersion(r.version);
        setStand(json);
        if (weiter) {
          waechter.melde(false);
          router.push(weiter);
          return;
        }
        setMeldung({ ton: "hinweis", text: `Gespeichert um ${ZEIT.format(r.zeitpunkt)}. Schon erzeugte Entwürfe ändern sich nicht.` });
      } else if (r.status === "fehler") {
        setServerFehler(r.feldFehler ?? {});
        setMeldung({ ton: "fehler", text: r.meldung });
      }
    });
  }

  const fehler = hinweise.filter((h) => h.stufe === "fehler").length;
  return (
    <Kontext value={kontext}>
      <div className="flex flex-col gap-6 pb-24">
        {meldung && (
          <Meldung ton={meldung.ton} className="sticky top-2 z-10 shadow-karte">
            {meldung.text}
          </Meldung>
        )}
        {haushaltsstromCent && <HaushaltsstromHinweis cent={haushaltsstromCent} geregelt={a.strom.aktiv} />}
        <AbschnittZustand />
        <AbschnittMietsache />
        <AbschnittBetriebskosten />
        <AbschnittStrom />
        <AbschnittMietzeit />
        <AbschnittMiete />
        <AbschnittZahlungKaution />
        <AbschnittAnlagen />
      </div>
      <div data-klebt-unten className="sticky bottom-0 z-10 -mx-4 border-t border-rand bg-flaeche/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-t-xl sm:border-x">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gedaempft" aria-live="polite">
            {!bearbeiten ? "Abgeschlossen, nur lesbar" : laeuft ? "Bitte warten …" : geaendert ? "Ungespeicherte Änderungen" : stand === null ? "Vorgaben, noch nicht gespeichert" : "Alles gespeichert"}
            {fehler > 0 && ` · ${fehler} ${fehler === 1 ? "Angabe" : "Angaben"} zu prüfen`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variante="sekundaer" groesse="klein" {...vorschau.knopf}>
              <Eye aria-hidden />
              Vorschau
            </Button>
            {/* Nichts zu speichern: Der Weg zurück bleibt. */}
            {weiter && !geaendert && stand !== null && (
              <Link href={weiter} className={buttonKlassen("primaer", "klein")}>
                Weiter
                <ArrowRight aria-hidden />
              </Link>
            )}
            {bearbeiten && !(weiter && !geaendert && stand !== null) && (
              <Button groesse="klein" variante="primaer" onClick={speichern} disabled={laeuft || (!geaendert && stand !== null)}>
                <Save aria-hidden />
                {weiter ? "Speichern und weiter" : "Speichern"}
              </Button>
            )}
          </div>
        </div>
      </div>
      <FormularFenster fenster={vorschau} titel="Vorschau des Vertragsentwurfs" beschreibung="Mit einem Platzhalter statt des Mieters. Was noch nicht feststeht, ist markiert.">
        {vorschau.offen && (
          <div className="pb-5">
            <VertragsVorschau vertrag={setzeVertrag(gelesen.werte, { entwurf: true })} />
          </div>
        )}
      </FormularFenster>
    </Kontext>
  );
}
