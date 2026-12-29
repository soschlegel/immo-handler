"use client";

import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import {
  entferneUebergabeFotoAktion,
  ladeUebergabeFotoHochAktion,
  schliesseUebergabeAbAktion,
  setzeUnterschriftAktion,
  speichereUebergabeAktion,
  verwerfeUebergabeAktion,
} from "@/app/(app)/uebergaben/aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { leseDatum } from "@/lib/datum";
import { AUFNAHME_SCHRITTE, fehltZumAbschluss, schluesselMitVorgabe, schrittAusAdresse } from "@/lib/uebergabe";
import { leseStand, standZuEingabe } from "@/lib/zaehler";
import { GROSS, GrosseEingabe, GrosserText, GrossesFeld, SchrittTitel } from "./aufnahme-teile";
import { PapierAngaben, PapierUmschalter, type PapierWerte } from "./schritt-papier";
import { SchrittRaeume, type RaumZeile } from "./schritt-raeume";
import { SchrittSchluessel, type SchluesselZeile } from "./schritt-schluessel";
import { UnterschriftFeld, type Rolle } from "./schritt-unterschriften";
import { SchrittZaehler, type ZaehlerWerte } from "./schritt-zaehler";
import type { AufnahmeDaten, AufnahmeErgebnis, AufnahmeFoto, AufnahmeZaehler } from "./typen";

const SCHRITTE = ["Angaben", "Zähler", "Schlüssel", "Räume", "Zusammenfassung", "Unterschriften"];
const OFFLINE = "Keine Verbindung zum Server. Bitte Internetverbindung prüfen und erneut versuchen.";

type Fehler = { meldung: string; feldFehler: Record<string, string> } | null;

/**
 * Aufnahme eines Übergabeprotokolls am Handy: ein Schritt je Bildschirm, Fortschritt oben, jeder Schritt speichert beim
 * Weitergehen sofort (Fotos und Unterschriften direkt). Alle Aufrufe laufen nacheinander mit der jeweils neuesten
 * Version. `zusammenfassung` ist die Protokoll-Ansicht vom Server (nach jedem Speichern aktuell).
 */
export function Aufnahme({ daten, zusammenfassung }: { daten: AufnahmeDaten; zusammenfassung: ReactNode }) {
  const id = useId();
  const router = useRouter();
  // Paket „navigation“: Der Schritt steht in der Adresse (`?schritt=`), Neuladen bleibt im Schritt.
  const suche = useSearchParams();
  const [schritt, setSchrittRoh] = useState(() => schrittAusAdresse(suche.get("schritt")));
  const setSchritt = (s: number) => {
    setSchrittRoh(s);
    const url = new URL(window.location.href);
    url.searchParams.set("schritt", AUFNAHME_SCHRITTE[s]);
    window.history.replaceState(null, "", url);
  };
  const [datum, setDatum] = useState(daten.datum);
  const [anwesende, setAnwesende] = useState(daten.anwesende);
  const [bemerkungen, setBemerkungen] = useState(daten.bemerkungen);
  const [neueZaehler, setNeueZaehler] = useState<AufnahmeZaehler[]>([]);
  const [werte, setWerte] = useState<ZaehlerWerte>(() =>
    Object.fromEntries(daten.zaehlerangaben.map((a) => [a.zaehlerId, { stand: standZuEingabe(a.stand), notiz: a.notiz ?? "" }])),
  );
  const [keineZaehler, setKeineZaehler] = useState(daten.keineZaehler);
  // Die üblichen Schlüsselarten bleiben auch nach dem Neuladen sichtbar (gespeichert werden nur Arten mit Anzahl > 0).
  const [schluessel, setSchluessel] = useState<SchluesselZeile[]>(schluesselMitVorgabe(daten.schluessel).map((s) => ({ ...s, notiz: s.notiz ?? "" })));
  const [raeume, setRaeume] = useState<RaumZeile[]>(daten.raeume.map((r, i) => ({ ...r, beschreibung: r.beschreibung ?? "", herkunft: i })));
  const [fotos, setFotos] = useState<AufnahmeFoto[]>(daten.fotos);
  const [unterschriften, setUnterschriften] = useState(daten.unterschriften);
  const [zuruecksetzungen, setZuruecksetzungen] = useState(0);
  const [version, setVersion] = useState(daten.version);
  const [fehler, setFehler] = useState<Fehler>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [laedtHoch, setLaedtHoch] = useState<string | null>(null);
  const [rueckfrage, setRueckfrage] = useState(false);
  const [papier, setPapier] = useState<PapierWerte>({ aktiv: false, hinweis: "", am: "", dokumentId: "" });
  const versionRef = useRef(daten.version);
  const kette = useRef<Promise<unknown>>(Promise.resolve());

  const zaehler = [...daten.zaehler, ...neueZaehler.filter((n) => !daten.zaehler.some((z) => z.id === n.id))];

  /** Führt Aufrufe nacheinander aus, jeweils mit der neuesten Version. */
  function inReihe<T>(f: (version: number) => Promise<AufnahmeErgebnis<T>>): Promise<AufnahmeErgebnis<T>> {
    const p = kette.current.then(async () => {
      const r = await f(versionRef.current).catch((): AufnahmeErgebnis<T> => ({ ok: false, meldung: OFFLINE }));
      if (r.ok && r.version > 0) {
        versionRef.current = r.version;
        setVersion(r.version);
      }
      if (r.ok && r.unterschriftenZurueckgesetzt) {
        setUnterschriften((u) => ({ vermieter: { ...u.vermieter, vorhanden: false }, mieter: { ...u.mieter, vorhanden: false } }));
        setZuruecksetzungen((n) => n + 1);
        setHinweis("Der Inhalt hat sich nach dem Unterschreiben geändert; bitte beide noch einmal unterschreiben.");
      }
      return r;
    });
    kette.current = p.catch(() => undefined);
    return p;
  }

  function zaehlerEingabe() {
    return {
      zaehlerangaben: zaehler.map((z) => ({ zaehlerId: z.id, stand: werte[z.id]?.stand ?? "", notiz: werte[z.id]?.notiz ?? "" })),
      keineZaehler,
    };
  }

  /** Speichert den Inhalt eines Schritts; true bei Erfolg. Feldfehler werden auf die angezeigten Zeilen umgesetzt. */
  async function speichere(s: number): Promise<boolean> {
    let eingabe: Record<string, unknown> | null = null;
    let zuordnen: (k: string) => string = (k) => k;
    if (s === 0) eingabe = { datum, anwesende };
    if (s === 1) eingabe = zaehlerEingabe();
    if (s === 2) {
      const gesendet = schluessel.map((z, i) => ({ z, i })).filter(({ z }) => z.art.trim() || z.anzahl > 0);
      eingabe = { schluessel: gesendet.map(({ z }) => z) };
      zuordnen = (k) => k.replace(/^schluessel\.(\d+)/, (_, j) => `schluessel.${gesendet[Number(j)]?.i ?? j}`);
    }
    if (s === 3) eingabe = { raeume: raeume.map(({ name, zustand, beschreibung, herkunft }) => ({ name, zustand, beschreibung, herkunft })) };
    if (s === 4) eingabe = { bemerkungen };
    if (!eingabe) return true;
    setLaeuft(true);
    const r = await inReihe((v) => speichereUebergabeAktion(daten.id, v, eingabe!));
    setLaeuft(false);
    if (!r.ok) {
      setFehler({ meldung: r.meldung, feldFehler: Object.fromEntries(Object.entries(r.feldFehler ?? {}).map(([k, m]) => [zuordnen(k), m])) });
      return false;
    }
    setFehler(null);
    if (s === 3) {
      // Fotos folgen ihrem Raum (der Server hat sie ebenso umgehängt).
      const neu = new Map(raeume.flatMap((r2, i) => (r2.herkunft === null ? [] : [[r2.herkunft, i] as const])));
      setFotos((f) => f.map((x) => (x.raumIndex !== null && neu.has(x.raumIndex) ? { ...x, raumIndex: neu.get(x.raumIndex)! } : x)));
      setRaeume((alt) => alt.map((r2, i) => ({ ...r2, herkunft: i })));
    }
    return true;
  }

  async function gehe(ziel: number) {
    if (ziel === schritt || laeuft) return;
    if (await speichere(schritt)) {
      setSchritt(ziel);
      window.scrollTo({ top: 0 });
    }
  }

  async function hochladen(raumIndex: number | null, dateien: File[]) {
    if (raumIndex !== null && !(await speichere(3))) return;
    const fehlerListe: string[] = [];
    for (const [n, datei] of dateien.entries()) {
      setLaedtHoch(`Lade Foto ${n + 1} von ${dateien.length} hoch …`);
      const fd = new FormData();
      fd.set("id", daten.id);
      fd.set("datei", datei);
      fd.set("raumIndex", raumIndex === null ? "" : String(raumIndex));
      const r = await inReihe(() => ladeUebergabeFotoHochAktion(fd));
      if (r.ok && r.wert) setFotos((f) => [...f, r.wert!]);
      else if (!r.ok) fehlerListe.push(`${datei.name}: ${r.feldFehler?.datei ?? r.meldung}`);
    }
    setLaedtHoch(null);
    setFehler(fehlerListe.length ? { meldung: fehlerListe.join(" · "), feldFehler: {} } : null);
  }

  async function entferneFoto(fotoId: string) {
    const r = await inReihe(() => entferneUebergabeFotoAktion(fotoId));
    if (r.ok) setFotos((f) => f.filter((x) => x.id !== fotoId));
    else setFehler({ meldung: r.meldung, feldFehler: {} });
  }

  async function unterschreibe(rolle: Rolle, name: string, bild: string | null | undefined): Promise<string | null> {
    const r = await inReihe((v) => setzeUnterschriftAktion(daten.id, v, bild === undefined ? { rolle, name } : { rolle, name, bild }));
    if (!r.ok) return r.feldFehler?.name ?? r.feldFehler?.bild ?? r.meldung;
    setUnterschriften((u) => ({ ...u, [rolle]: { name, vorhanden: bild === undefined ? u[rolle].vorhanden : bild !== null } }));
    return null;
  }

  async function abschliessen() {
    setLaeuft(true);
    const r = await inReihe((v) =>
      schliesseUebergabeAbAktion(daten.id, v, papier.aktiv ? { hinweis: papier.hinweis, am: papier.am, dokumentId: papier.dokumentId } : null),
    );
    setLaeuft(false);
    setRueckfrage(false);
    if (!r.ok) return setFehler({ meldung: r.meldung, feldFehler: r.feldFehler ?? {} });
    router.refresh();
  }

  const fehlt = fehltZumAbschluss({
    datum: leseDatum(datum),
    zaehlerangaben: zaehler.filter((z) => leseStand(werte[z.id]?.stand ?? "")).map((z) => ({ zaehlerId: z.id, stand: "", notiz: null })),
    keineZaehler,
    unterschriftVermieterSha: unterschriften.vermieter.vorhanden ? "ja" : null,
    unterschriftVermieterName: unterschriften.vermieter.name,
    unterschriftMieterSha: unterschriften.mieter.vorhanden ? "ja" : null,
    unterschriftMieterName: unterschriften.mieter.name,
    papier: papier.aktiv,
  });
  if (papier.aktiv && !papier.hinweis.trim()) fehlt.push("Hinweis zu den Unterschriften auf Papier");
  const feldFehler = fehler?.feldFehler ?? {};
  const letzter = schritt === SCHRITTE.length - 1;

  return (
    <div className="mx-auto max-w-2xl">
      <nav aria-label="Fortschritt" className="mb-5">
        <p className="text-sm">
          <span className="font-semibold">
            Schritt {schritt + 1} von {SCHRITTE.length}
          </span>
          <span className="text-gedaempft"> · {SCHRITTE[schritt]}</span>
        </p>
        <ol className="mt-2 grid grid-cols-6 gap-1.5">
          {SCHRITTE.map((titel, i) => (
            <li key={titel}>
              <button
                type="button"
                onClick={() => gehe(i)}
                aria-label={`Schritt ${i + 1}: ${titel}`}
                aria-current={i === schritt ? "step" : undefined}
                className="flex h-8 w-full items-center"
              >
                <span className={cn("h-2 w-full rounded-full", i < schritt ? "bg-akzent/60" : i === schritt ? "bg-akzent" : "bg-rand")} />
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {hinweis && (
        <Meldung ton="hinweis" className="mb-4">
          {hinweis}
        </Meldung>
      )}
      {fehler && <Meldung className="mb-4">{fehler.meldung}</Meldung>}

      {schritt === 0 && (
        <div className="flex flex-col gap-4">
          <SchrittTitel titel="Angaben" text="Am Übergabeort ist eine Internetverbindung nötig; die App speichert nichts offline." />
          <GrossesFeld id={`${id}-datum`} beschriftung="Datum der Übergabe" fehler={feldFehler.datum}>
            <GrosseEingabe id={`${id}-datum`} type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
          </GrossesFeld>
          <GrossesFeld id={`${id}-anwesende`} beschriftung="Anwesende" hinweis="z. B. Vermieterin, Mieter, Zeuge" fehler={feldFehler.anwesende}>
            <GrosserText id={`${id}-anwesende`} rows={3} value={anwesende} onChange={(e) => setAnwesende(e.target.value)} />
          </GrossesFeld>
          <div className="mt-4 border-t border-rand pt-4">
            <LoeschenDialog
              knopf="Entwurf verwerfen"
              art="verwerfen"
              was="Entwurf"
              aktion={verwerfeUebergabeAktion}
              id={daten.id}
              text="Alle Angaben und Fotos dieses Entwurfs werden gelöscht."
            />
          </div>
        </div>
      )}
      {schritt === 1 && (
        <SchrittZaehler
          zaehler={zaehler}
          werte={werte}
          setWerte={setWerte}
          keineZaehler={keineZaehler}
          setKeineZaehler={setKeineZaehler}
          feldFehler={feldFehler}
          wohnungId={daten.wohnungId}
          onZaehlerAngelegt={(z) => setNeueZaehler((n) => [...n, z])}
        />
      )}
      {schritt === 2 && <SchrittSchluessel schluessel={schluessel} setSchluessel={setSchluessel} feldFehler={feldFehler} />}
      {schritt === 3 && (
        <SchrittRaeume
          protokollId={daten.id}
          raeume={raeume}
          setRaeume={setRaeume}
          fotos={fotos}
          feldFehler={feldFehler}
          hochladen={hochladen}
          laedtHoch={laedtHoch}
          onFotoEntfernen={entferneFoto}
        />
      )}
      {schritt === 4 && (
        <div className="flex flex-col gap-5">
          <SchrittTitel titel="Zusammenfassung" text="Bitte gemeinsam durchsehen. Änderungen über die Schritte oben." />
          <GrossesFeld id={`${id}-bemerkungen`} beschriftung="Bemerkungen" hinweis="z. B. Vereinbarungen, Renovierung, Rückgabe der Kaution" fehler={feldFehler.bemerkungen}>
            <GrosserText id={`${id}-bemerkungen`} rows={3} value={bemerkungen} onChange={(e) => setBemerkungen(e.target.value)} />
          </GrossesFeld>
          <div className="rounded-xl border border-rand bg-flaeche p-4">{zusammenfassung}</div>
        </div>
      )}
      {schritt === 5 && (
        <div className="flex flex-col gap-4">
          <SchrittTitel
            titel="Unterschriften"
            text="Beide unterschreiben mit dem Finger. Die Unterschrift wird als Bild gespeichert und ist keine qualifizierte elektronische Signatur."
          />
          <PapierUmschalter werte={papier} setWerte={setPapier} />
          {papier.aktiv && <PapierAngaben werte={papier} setWerte={setPapier} dokumente={daten.dokumente} mietverhaeltnisId={daten.mietverhaeltnisId} feldFehler={feldFehler} />}
          {!papier.aktiv && (["vermieter", "mieter"] as const).map((rolle) => (
            <UnterschriftFeld
              key={`${rolle}-${zuruecksetzungen}`}
              protokollId={daten.id}
              version={version}
              rolle={rolle}
              titel={rolle === "vermieter" ? "Vermieter" : "Mieter"}
              stand={{
                name: unterschriften[rolle].name || daten.namenVorschlag[rolle],
                vorhanden: unterschriften[rolle].vorhanden,
              }}
              speichern={unterschreibe}
            />
          ))}
          {fehlt.length > 0 && (
            <p className="text-sm text-gedaempft">
              Zum Abschließen fehlt noch: <span className="font-medium text-text">{fehlt.join(", ")}</span>
            </p>
          )}
        </div>
      )}

      {/* Beim Unterschreiben steht die Leiste nicht fest unten, damit sie das Unterschriftsfeld nicht überdeckt. */}
      <div
        className={cn(
          "z-10 -mx-4 mt-6 flex gap-3 border-t border-rand bg-grund/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border",
          !letzter && "sticky bottom-0",
        )}
        data-klebt-unten
        data-testid="aufnahme-leiste"
      >
        <Button variante="sekundaer" className={cn(GROSS, "flex-1")} disabled={schritt === 0 || laeuft} onClick={() => gehe(schritt - 1)}>
          <ChevronLeft aria-hidden /> Zurück
        </Button>
        {letzter ? (
          <Button className={cn(GROSS, "flex-[2]")} disabled={laeuft || fehlt.length > 0} onClick={() => setRueckfrage(true)}>
            <Lock aria-hidden /> Abschließen
          </Button>
        ) : (
          <Button className={cn(GROSS, "flex-[2]")} disabled={laeuft || !!laedtHoch} onClick={() => gehe(schritt + 1)}>
            {laeuft ? "Speichert …" : "Weiter"} <ChevronRight aria-hidden />
          </Button>
        )}
      </div>

      <Dialog
        offen={rueckfrage}
        onSchliessen={() => setRueckfrage(false)}
        titel="Protokoll abschließen?"
        beschreibung={
          papier.aktiv
            ? "Danach lässt sich das Protokoll nicht mehr ändern. Die Zählerstände werden an den Zählern gespeichert. Im PDF steht „Auf Papier unterschrieben“; am Gerät gezeichnete Unterschriften entfallen."
            : "Danach lässt sich das Protokoll nicht mehr ändern. Die Zählerstände werden an den Zählern gespeichert."
        }
        aktionen={
          <>
            <Button variante="sekundaer" className={GROSS} onClick={() => setRueckfrage(false)} disabled={laeuft}>
              Abbrechen
            </Button>
            <Button className={GROSS} onClick={abschliessen} disabled={laeuft}>
              {laeuft ? "Bitte warten …" : "Endgültig abschließen"}
            </Button>
          </>
        }
      />
    </div>
  );
}
