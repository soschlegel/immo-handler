"use client";

// Formular eines Mietvertragsentwurfs: Abschnitte, Prüfung und Warnungen live neben den Feldern, Zwischenspeichern,
// Vorschau des Vertragstexts (HTML) und „Vertrag erzeugen“ mit Rückfrage.

import { Eye, FileCheck2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { erzeugeMietvertragAktion, speichereMietvertragsentwurfAktion } from "@/app/(app)/mietvertraege/aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { leseDatum } from "@/lib/datum";
import { werteAus, type Angaben } from "@/lib/mietvertrag/angaben";
import { pruefeAngaben } from "@/lib/mietvertrag/pruefung";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { AbschnittMiete, AbschnittBetriebskosten, AbschnittMietzeit, AbschnittZahlungKaution } from "./abschnitte-miete";
import { AbschnittMietsache, AbschnittParteien } from "./abschnitte-parteien";
import { AbschnittAbschluss, AbschnittAnlagen, AbschnittZustand } from "./abschnitte-weiteres";
import { Kontext, mitWert, type FeldMeldungen, type FormularKontext, type KontoVorschlag } from "./formular-felder";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { VertragsVorschau } from "./vorschau";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeStyle: "short" });

export function MietvertragFormular({
  id,
  version: startVersion,
  angaben: start,
  heute,
  konten = [],
  schonUnterschrieben = false,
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
}) {
  const router = useRouter();
  const [a, setA] = useState(start);
  const [gespeichert, setGespeichert] = useState(() => JSON.stringify(start));
  const [version, setVersion] = useState(startVersion);
  const [serverFehler, setServerFehler] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState<{ ton: "fehler" | "hinweis"; text: string } | null>(null);
  const [zeigePflicht, setZeigePflicht] = useState(false);
  const vorschau = useFormularFenster("vertragsvorschau");
  const [rueckfrage, setRueckfrage] = useState(false);
  const [laeuft, starte] = useTransition();
  const geaendert = JSON.stringify(a) !== gespeichert;

  const gelesen = useMemo(() => werteAus(a), [a]);
  const hinweise = useMemo(() => pruefeAngaben(gelesen, { heute: leseDatum(heute)!, vollstaendig: true }), [gelesen, heute]);
  const offen = hinweise.filter((h) => h.stufe === "fehler");

  const setze = useCallback((pfad: string, wert: unknown) => {
    setA((alt) => mitWert(alt, pfad, wert));
    setServerFehler((f) => {
      if (!(pfad in f)) return f;
      const { [pfad]: _, ...rest } = f;
      void _;
      return rest;
    });
  }, []);

  const meldungen = useCallback(
    (pfad: string): FeldMeldungen => {
      const hier = hinweise.filter((h) => h.feld === pfad);
      // Fehlende Pflichtangaben erst nach einem Versuch zu erzeugen zeigen, alles andere sofort.
      const fehler = serverFehler[pfad] ?? hier.find((h) => h.stufe === "fehler" && (zeigePflicht || !h.pflicht))?.text;
      return { fehler, warnungen: hier.filter((h) => h.stufe === "warnung").map((h) => h.text) };
    },
    [hinweise, serverFehler, zeigePflicht],
  );

  const kontext: FormularKontext = useMemo(() => ({ a, setze, meldungen, gesperrt: laeuft, konten }), [a, setze, meldungen, laeuft, konten]);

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
      const r = await erzeugeMietvertragAktion(id, v, schonUnterschrieben);
      if (r.status === "fehler") {
        setServerFehler(r.feldFehler ?? {});
        setMeldung({ ton: "fehler", text: r.meldung });
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      setGespeichert(JSON.stringify(a));
      router.refresh();
    });
  }

  function erzeugenFragen() {
    setZeigePflicht(true);
    if (offen.length > 0) {
      setMeldung({ ton: "fehler", text: `Es fehlen noch Angaben oder sind ungültig (${offen.length}). Sie sind an den Feldern markiert.` });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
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
        <AbschnittParteien />
        <AbschnittMietsache />
        <AbschnittMietzeit />
        <AbschnittMiete />
        <AbschnittBetriebskosten />
        <AbschnittZahlungKaution />
        <AbschnittZustand />
        <AbschnittAnlagen />
        <AbschnittAbschluss />
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-rand bg-flaeche/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-t-xl sm:border-x">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gedaempft" aria-live="polite">
            {laeuft ? "Bitte warten …" : geaendert ? "Ungespeicherte Änderungen" : "Alles gespeichert"}
            {offen.length > 0 && ` · ${offen.length} Angabe${offen.length === 1 ? "" : "n"} offen`}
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
            dieser Entwurf nicht mehr ändern; für Änderungen kopieren Sie ihn als neuen Entwurf.
          </p>
          {schonUnterschrieben && (
            <Meldung>
              Für dieses Mietverhältnis gibt es schon einen unterschriebenen Mietvertrag. Er bleibt unverändert; der neue
              Vertrag ersetzt ihn nicht von selbst und gilt erst, wenn er erneut unterschrieben ist.
            </Meldung>
          )}
          <p className="font-medium">Muster der App, keine Rechtsberatung: Bitte das PDF vor der Verwendung prüfen.</p>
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
