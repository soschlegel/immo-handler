"use client";

// Formularabschnitte „Vertragsparteien“ und „Mietsache“.

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RAEUME, RAUM_TEXT } from "@/lib/mietvertrag/angaben";
import { MAX_SCHLUESSEL, schluesselWeichenAb } from "@/lib/schluessel";
import { Abschnitt, Abweichung, Feld, Meldungen, useFormular, Wahl, Zwischentitel } from "./formular-felder";

/** Knopf zum Entfernen einer Zeile einer Liste. */
export function Entfernen({ beschriftung, onClick }: { beschriftung: string; onClick: () => void }) {
  const { gesperrt } = useFormular();
  return (
    <Button variante="geist" groesse="icon" aria-label={beschriftung} title={beschriftung} onClick={onClick} disabled={gesperrt}>
      <Trash2 aria-hidden />
    </Button>
  );
}

export function Hinzufuegen({ text, onClick }: { text: string; onClick: () => void }) {
  const { gesperrt } = useFormular();
  return (
    <div className="sm:col-span-2">
      <Button variante="sekundaer" groesse="klein" onClick={onClick} disabled={gesperrt}>
        <Plus aria-hidden />
        {text}
      </Button>
    </div>
  );
}

export function AbschnittParteien() {
  const { a, setze, meldungen } = useFormular();
  return (
    <Abschnitt id="parteien" titel="1. Vertragsparteien" beschreibung="Vermieter aus den Eigentümern der Einheit (ohne Eigentümer: Angaben des Betreibers), Mieter aus dem Mietverhältnis. Änderungen gelten nur für diesen Vertrag.">
      <Zwischentitel>Vermieter</Zwischentitel>
      <Feld pfad="vermieter.name" beschriftung={a.weitereVermieter.length > 0 ? "Vermieter 1: Name oder Firma" : "Name oder Firma"} pflicht breit />
      <Feld pfad="vermieter.anschrift" beschriftung="Anschrift" typ="textbereich" zeilen={2} pflicht breit />
      {a.weitereVermieter.map((_, i) => (
        <div key={i} className="grid gap-3 rounded-lg border border-rand p-3 sm:col-span-2 sm:grid-cols-[1fr_auto]">
          <Feld pfad={`weitereVermieter.${i}.name`} beschriftung={`Vermieter ${i + 2}: Name oder Firma`} pflicht />
          <div className="flex items-end justify-end">
            <Entfernen
              beschriftung={`Vermieter ${i + 2} entfernen`}
              onClick={() => setze("weitereVermieter", a.weitereVermieter.filter((__, j) => j !== i))}
            />
          </div>
          <Feld pfad={`weitereVermieter.${i}.anschrift`} beschriftung="Anschrift" typ="textbereich" zeilen={2} pflicht className="sm:col-span-2" />
        </div>
      ))}
      {a.weitereVermieter.length < 9 && (
        <Hinzufuegen text="Weiteren Vermieter hinzufügen" onClick={() => setze("weitereVermieter", [...a.weitereVermieter, { name: "", anschrift: "" }])} />
      )}
      <Feld pfad="vermieter.vertreter" beschriftung="Vertreten durch" hinweis="optional, z. B. Hausverwaltung" breit />
      <Feld pfad="vermieter.email" beschriftung="E-Mail" typ="email" />
      <Feld pfad="vermieter.telefon" beschriftung="Telefon" typ="tel" />

      <Zwischentitel>Mieter</Zwischentitel>
      {a.mieter.map((_, i) => (
        <div key={i} className="grid gap-3 rounded-lg border border-rand p-3 sm:col-span-2 sm:grid-cols-[1fr_11rem_auto]">
          <Feld pfad={`mieter.${i}.name`} beschriftung={`Mieter ${i + 1}: Name`} pflicht />
          <Feld pfad={`mieter.${i}.geburtsdatum`} beschriftung="Geburtsdatum" typ="datum" />
          <div className="flex items-end justify-end">
            <Entfernen beschriftung={`Mieter ${i + 1} entfernen`} onClick={() => setze("mieter", a.mieter.filter((__, j) => j !== i))} />
          </div>
          <Feld pfad={`mieter.${i}.anschrift`} beschriftung="Bisherige Anschrift" className="sm:col-span-3" />
          <Feld pfad={`mieter.${i}.email`} beschriftung="E-Mail" typ="email" />
          <Feld pfad={`mieter.${i}.telefon`} beschriftung="Telefon" typ="tel" className="sm:col-span-2" />
        </div>
      ))}
      <div data-feld="mieter" className="sm:col-span-2">
        <Meldungen m={meldungen("mieter")} />
      </div>
      {a.mieter.length < 10 && (
        <Hinzufuegen text="Mieter hinzufügen" onClick={() => setze("mieter", [...a.mieter, { name: "", geburtsdatum: "", anschrift: "", email: "", telefon: "" }])} />
      )}
    </Abschnitt>
  );
}

export function AbschnittMietsache() {
  const { bedingungen } = useFormular();
  return (
    <Abschnitt id="mietsache" titel={bedingungen ? "Räume, Schlüssel und Grundstück" : "2. Mietsache"} beschreibung={bedingungen ? "Anschrift, Wohnfläche und Zimmer kommen aus der Einheit." : undefined}>
      {!bedingungen && <MietsacheAngaben />}
      <RaeumeUndSchluessel />
    </Abschnitt>
  );
}

function MietsacheAngaben() {
  const { a } = useFormular();
  return (
    <>
      <Feld
        pfad="mietsache.art"
        beschriftung="Art"
        typ="auswahl"
        optionen={[
          { wert: "WOHNUNG", text: "Wohnung" },
          { wert: "EIGENTUMSWOHNUNG", text: "Eigentumswohnung" },
          { wert: "HAUS", text: "Haus" },
          { wert: "ANDERES", text: "Anderes" },
        ]}
      />
      {a.mietsache.art === "ANDERES" ? (
        <Feld pfad="mietsache.artText" beschriftung="Art (im Satz)" platzhalter="z. B. das Apartment" pflicht />
      ) : (
        <div className="hidden sm:block" />
      )}
      <Feld pfad="mietsache.bezeichnung" beschriftung="Bezeichnung" pflicht />
      <Feld pfad="mietsache.lage" beschriftung="Lage" platzhalter="z. B. 2. OG links" />
      <Feld pfad="mietsache.strasse" beschriftung="Straße und Hausnummer" pflicht breit />
      <Feld pfad="mietsache.plz" beschriftung="PLZ" pflicht />
      <Feld pfad="mietsache.ort" beschriftung="Ort" pflicht />
      <Feld pfad="mietsache.wohnflaeche" beschriftung="Wohnfläche in m²" typ="zahl" />
      <Feld pfad="mietsache.zimmer" beschriftung="Zimmer" typ="zahl" />
      <Feld
        pfad="mietsache.personen"
        beschriftung="Personen bei Einzug"
        typ="zahl"
        hinweis="Optional: alle, die einziehen, auch Kinder. Leer = der Vertrag nennt keine Zahl; die Regeln zur Belegung stehen immer darin."
        breit
      />
    </>
  );
}

function RaeumeUndSchluessel() {
  const { a, setze, gesperrt, bedingungen, schluesselDerEinheit = [] } = useFormular();
  // Nie still überschreiben. Vertragsbedingungen (Paket „schluessel“): anbieten, solange hier noch keine Anzahl steht; im Vertragsentwurf (Paket
  // „vertragrest“), solange die Felder von der Einheit abweichen.
  const { schluessel } = a.mietsache;
  const anbieten = schluesselDerEinheit.length > 0 && (bedingungen ? schluessel.every((s) => !s.anzahl.trim()) : schluesselWeichenAb(schluessel, schluesselDerEinheit));
  const raeume = a.mietsache.raeume;
  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Mitvermietete Räume und Flächen</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {RAEUME.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={raeume.includes(r)}
                disabled={gesperrt}
                onChange={(e) =>
                  setze("mietsache.raeume", e.target.checked ? RAEUME.filter((x) => x === r || raeume.includes(x)) : raeume.filter((x) => x !== r))
                }
                className="size-4 accent-akzent"
              />
              {RAUM_TEXT[r]}
            </label>
          ))}
        </div>
        <Abweichung pfad="mietsache.raeume" />
      </fieldset>
      <Feld
        pfad="mietsache.raeumeText"
        beschriftung="Nähere Angaben"
        hinweis="z. B. Kellerraum Nr. 4, Stellplatz Nr. 12; bei „Sonstiges“ Pflicht. Ein Stellplatz ist in der Grundmiete enthalten."
        pflicht={raeume.includes("SONSTIGES")}
        breit
      />

      {a.mietsache.art === "HAUS" && <HausAngaben />}

      <Zwischentitel>Schlüssel</Zwischentitel>
      {anbieten && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-rand bg-flaeche-2/40 p-3 text-sm sm:col-span-2" data-testid="schluessel-der-wohnung">
          <p>An der Wohnung gepflegt: {schluesselDerEinheit.map((s) => `${s.art}: ${s.anzahl}`).join(", ")}{!bedingungen && schluessel.length > 0 && ". Übernehmen ersetzt die Schlüssel unten."}</p>
          <Button variante="sekundaer" groesse="klein" onClick={() => setze("mietsache.schluessel", schluesselDerEinheit)} disabled={gesperrt}>
            Schlüssel der Wohnung übernehmen
          </Button>
        </div>
      )}
      {a.mietsache.schluessel.map((_, i) => (
        <div key={i} className="grid grid-cols-[1fr_6rem_auto] items-start gap-3 sm:col-span-2">
          <Feld pfad={`mietsache.schluessel.${i}.art`} beschriftung="Schlüssel" />
          <Feld pfad={`mietsache.schluessel.${i}.anzahl`} beschriftung="Anzahl" typ="zahl" />
          <div className="pt-7">
            <Entfernen
              beschriftung={`Schlüssel ${i + 1} entfernen`}
              onClick={() => setze("mietsache.schluessel", a.mietsache.schluessel.filter((__, j) => j !== i))}
            />
          </div>
        </div>
      ))}
      <div className="sm:col-span-2 empty:hidden">
        <Abweichung pfad="mietsache.schluessel" />
      </div>
      {a.mietsache.schluessel.length < MAX_SCHLUESSEL && (
        <Hinzufuegen text="Schlüssel hinzufügen" onClick={() => setze("mietsache.schluessel", [...a.mietsache.schluessel, { art: "", anzahl: "" }])} />
      )}
      <p className="text-xs text-gedaempft sm:col-span-2">Die Mietsache dient nur Wohnzwecken; das steht fest im Vertrag.</p>
    </>
  );
}

const PFLICHT_OPTIONEN = (mieter: string, vermieter: string) => [
  { wert: "OFFEN", text: "keine Regelung im Vertrag", hinweis: "Es gilt das Gesetz; der Vermieter bleibt zuständig." },
  { wert: "MIETER", text: "der Mieter", hinweis: mieter },
  { wert: "VERMIETER", text: "der Vermieter bzw. ein beauftragter Dienst", hinweis: vermieter },
];

/** Vorlage 1.1: Grundstück, Garten, Wege und Wartung eines vermieteten Hauses. */
function HausAngaben() {
  const { a } = useFormular();
  const h = a.haus;
  return (
    <>
      <Zwischentitel>Haus und Grundstück</Zwischentitel>
      <Wahl
        pfad="haus.grundstueck"
        beschriftung="Mitvermietetes Grundstück"
        optionen={[
          { wert: "GANZ", text: "das ganze Grundstück", hinweis: "mit Garten, Zugängen und Zufahrt zur alleinigen Nutzung" },
          { wert: "TEIL", text: "nur ein Teil", hinweis: "z. B. wenn der Vermieter einen Teil selbst nutzt" },
        ]}
      />
      <Feld pfad="haus.grundstueckFlaeche" beschriftung="Grundstücksfläche in m²" typ="zahl" />
      <Feld
        pfad="haus.grundstueckText"
        beschriftung={h.grundstueck === "TEIL" ? "Mitvermieteter Teil" : "Ausgenommen (optional)"}
        platzhalter={h.grundstueck === "TEIL" ? "z. B. Garten hinter dem Haus und Stellplatz vor der Garage" : "z. B. die Garage"}
        pflicht={h.grundstueck === "TEIL"}
        typ="textbereich"
        zeilen={2}
        breit
      />
      <Wahl
        pfad="haus.garten"
        beschriftung="Wer pflegt den Garten?"
        optionen={PFLICHT_OPTIONEN(
          "einfache, ortsübliche Pflege; Baumfällungen und Facharbeiten bleiben beim Vermieter; keine Umlage dafür",
          "Kosten als Betriebskosten (Gartenpflege)",
        )}
      />
      {h.garten === "MIETER" && (
        <Feld
          pfad="haus.gartenText"
          beschriftung="Umfang der Gartenpflege (optional)"
          hinweis="Leer = Rasen mähen, Unkraut und Laub entfernen, Hecken und Sträucher in üblichem Umfang schneiden."
          typ="textbereich"
          zeilen={2}
          breit
        />
      )}
      <Wahl
        pfad="haus.wege"
        beschriftung="Wer übernimmt Reinigung und Winterdienst auf Zugängen und Gehweg?"
        optionen={PFLICHT_OPTIONEN(
          "im Umfang der örtlichen Satzung, mit Vertretung bei Abwesenheit; keine Umlage dafür",
          "Kosten als Betriebskosten, soweit umlagefähig",
        )}
      />
      <Wahl
        pfad="haus.wartung"
        beschriftung="Wer beauftragt Schornsteinfeger und Wartung der Heizung?"
        optionen={PFLICHT_OPTIONEN(
          "Mieter beauftragt und zahlt direkt; Reparaturen bleiben beim Vermieter",
          "Mieter ermöglicht den Zugang; Kosten als Betriebskosten",
        )}
      />
    </>
  );
}
