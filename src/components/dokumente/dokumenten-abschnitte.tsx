"use client";

// Tabelle der Dokumente eines Orts (Pakete „dokumente2“, „objektseite“): in Abschnitten, die sich zuklappen lassen, Abrechnungen und
// Rechnungen je Jahr (neuestes offen), ältere Fassungen eingeklappt; je Abschnitt bzw. Jahr nur die neuesten Einträge, der Rest
// klappt auf. Ab zehn Dokumenten mit Suche und Filtern. Die Regeln stehen in `src/lib/dokumente/`. An einer Abrechnung
// (`gegliedert={false}`) eine Liste in der Reihenfolge der Rollen. Lange Listen kommen als Vorschau (`vorschau`); die ganze Liste
// lädt nach, sobald jemand sie braucht.

import { ChevronRight, Search } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import { ladeDokumentlisteAktion } from "@/app/(app)/dokumente/listen-aktion";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { KlappKnopf } from "@/components/ui/klapp-knopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, ZWISCHENZEILE } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { ortSchluessel, type Ort } from "@/lib/dokument-ort";
import { ABSCHNITT_TITEL, ABSCHNITTE, type Abschnitt } from "@/lib/dokumente/abschnitt";
import { gruppiereFassungen, type Fassungen } from "@/lib/dokumente/fassungen";
import { gliedereKurz, grenzeFuer, type ListenVorschau } from "@/lib/dokumente/kurz";
import type { ListenDokument } from "@/lib/dokumente/listen-dokument";
import { FILTER_AB, filtere, istGefiltert, OHNE_FILTER, type ListenFilter } from "@/lib/dokumente/liste";
import { nichtGedruckt } from "@/lib/druck";
import { klappStand } from "@/lib/kurzliste";
import { spalte } from "@/lib/tabellen-spalten";
import { DokumentEintragZeilen } from "./dokument-zeile";
import { TitelSammlung } from "./titel-sammlung";

const SPALTEN = 5;
const umschalten = (alt: ReadonlySet<string>, wert: string) => {
  const neu = new Set(alt);
  if (!neu.delete(wert)) neu.add(wert);
  return neu;
};

export interface AbschnitteProps {
  /** alle Dokumente; null, wenn die Liste zu lang ist und nur `vorschau` mitkommt */
  dokumente: ListenDokument[] | null;
  vorschau: ListenVorschau<ListenDokument>;
  /** Kennung des Stands auf dem Server (nachgeladene Liste erneuern) */
  stand: string;
  ort: Ort;
  schreiben: boolean;
  gegliedert: boolean;
}

/** Die ganze Liste: gleich mitgeschickt oder auf Anforderung nachgeladen und bei neuem Stand erneuert. */
function useListe({ dokumente, ort, stand }: Pick<AbschnitteProps, "dokumente" | "ort" | "stand">) {
  const [geladen, setGeladen] = useState<{ stand: string; dokumente: ListenDokument[] } | null>(null);
  const [fehler, setFehler] = useState(false);
  const [laedt, starte] = useTransition();
  const lade = () =>
    starte(async () => {
      const liste = await ladeDokumentlisteAktion(ortSchluessel(ort)).catch(() => null);
      setFehler(liste === null);
      if (liste) setGeladen({ stand, dokumente: liste });
    });
  const veraltet = dokumente === null && geladen !== null && geladen.stand !== stand;
  useEffect(() => {
    if (veraltet) lade();
    // Nur bei neuem Stand vom Server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stand]);
  const alle = dokumente ?? geladen?.dokumente ?? null;
  return { alle, laedt, fehler, brauche: () => alle === null && !laedt && lade() };
}

export function DokumentenAbschnitte({ dokumente, vorschau, stand, ort, schreiben, gegliedert }: AbschnitteProps) {
  const basis = useId();
  const [filter, setFilter] = useState(OHNE_FILTER);
  /** Jahre („abrechnungen:2024“), die vom Ausgangsstand (neuestes offen) abweichen */
  const [umgeschaltet, setUmgeschaltet] = useState<ReadonlySet<string>>(new Set());
  const [zugeklappt, setZugeklappt] = useState<ReadonlySet<string>>(new Set());
  /** Schritte, um die eine Gruppe weiter aufgeklappt ist */
  const [schritte, setSchritte] = useState<Record<string, number>>({});
  const { alle, laedt, fehler, brauche } = useListe({ dokumente, ort, stand });

  const gefiltert = istGefiltert(filter);
  const grenze = grenzeFuer(filter, gefiltert);
  const treffer = alle && filtere(alle, filter);
  const abschnitte = !gegliedert ? [] : treffer ? gliedereKurz(treffer) : gefiltert ? [] : vorschau.abschnitte;
  const wartet = gefiltert && !treffer;

  const filtern = (neu: ListenFilter) => {
    setFilter(neu);
    // Schritte gehören zur bisherigen Auswahl.
    setSchritte({});
    if (istGefiltert(neu)) brauche();
  };

  /** Zeilen einer Gruppe bis zur Grenze, darunter der Knopf für den Rest. */
  const zeilen = (schluessel: string, name: string, eintraege: Fassungen<ListenDokument>[], anzahl: number) => {
    const n = schritte[schluessel] ?? 0;
    const s = klappStand(anzahl, grenze, n);
    const id = `${basis}-${schluessel}-mehr`;
    return [
      ...eintraege.slice(0, s.sichtbar).map((f) => <DokumentEintragZeilen key={f.neueste.id} f={f} ortArt={ort.art} schreiben={schreiben} />),
      ...(anzahl > grenze
        ? [
            <tr key="mehr" id={id} className={cn(ZWISCHENZEILE, "scroll-my-20", s.rest === 0 && "print:hidden")}>
              <td colSpan={SPALTEN} className="p-0">
                <div data-druck-text={nichtGedruckt(s.rest, "weiteres Dokument", "weitere Dokumente") ?? ""} className="px-4 py-1" />
                <div className="px-3 py-1.5">
                <KlappKnopf
                  stand={s}
                  schritte={n}
                  was={name}
                  laedt={eintraege.length < s.sichtbar && laedt}
                  setze={(neu) => {
                    setSchritte((alt) => ({ ...alt, [schluessel]: neu }));
                    if (neu > 0) brauche();
                    // Nach dem Zuklappen liegt der Knopf sonst weit über dem Bildschirm.
                    else requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "nearest" }));
                  }}
                />
                </div>
              </td>
            </tr>,
          ]
        : []),
    ];
  };

  return (
    <>
      {gegliedert && vorschau.gesamt >= FILTER_AB && <FilterZeile filter={filter} setze={filtern} brauche={brauche} vorschau={vorschau} />}
      {schreiben && vorschau.technischeTitel > 0 && (
        <div className="mb-3">
          <TitelSammlung anzahl={vorschau.technischeTitel} dokumente={alle} laden={brauche} />
        </div>
      )}
      {fehler && !alle && (
        <Kasten>
          <span role="alert">Die Liste ließ sich nicht laden.</span>
          <Button variante="sekundaer" groesse="klein" onClick={brauche}>
            Noch einmal versuchen
          </Button>
        </Kasten>
      )}
      {wartet ? (
        !fehler && (
          <Kasten>
            <span role="status">Dokumente werden geladen …</span>
          </Kasten>
        )
      ) : treffer?.length === 0 ? (
        <Kasten>
          <span role="status">Kein Dokument passt zum Filter.</span>
          <Button variante="sekundaer" groesse="klein" onClick={() => filtern(OHNE_FILTER)}>
            Filter zurücksetzen
          </Button>
        </Kasten>
      ) : (
        <Tabelle karten>
          <TabellenKopf>
            <tr>
              <KopfZelle>Dokument</KopfZelle>
              <KopfZelle className={spalte("dokumente", "datum")}>Datum</KopfZelle>
              <KopfZelle className={spalte("dokumente", "kategorie")}>Kategorie</KopfZelle>
              <KopfZelle className={spalte("dokumente", "ki")}>KI</KopfZelle>
              <KopfZelle rechts>
                <span className="sr-only">Senden und herunterladen</span>
              </KopfZelle>
            </tr>
          </TabellenKopf>
          {!gegliedert && treffer && <TabellenRumpf>{((alleFassungen) => zeilen("liste", "Dokumente", alleFassungen, alleFassungen.length))(gruppiereFassungen(treffer))}</TabellenRumpf>}
          {abschnitte.map((a, i) => {
            const titel = ABSCHNITT_TITEL[a.abschnitt];
            const abschnittOffen = gefiltert || !zugeklappt.has(a.abschnitt);
            const mitJahren = a.gruppen[0].jahr !== null;
            // Auch die Jahre selbst: die neuesten zuerst, weitere klappen auf.
            const jahresSchluessel = `${a.abschnitt}:jahre`;
            const jahresStand = klappStand(a.gruppen.length, grenze, schritte[jahresSchluessel] ?? 0);
            return (
              <TabellenRumpf key={a.abschnitt} data-abschnitt={a.abschnitt} aria-labelledby={`${basis}-${a.abschnitt}`} className={cn(i > 0 && "border-t border-rand")}>
                <tr className={cn(ZWISCHENZEILE, "bg-flaeche-2/60")}>
                  <th id={`${basis}-${a.abschnitt}`} scope="rowgroup" colSpan={SPALTEN} className="p-0 text-left text-sm font-semibold">
                    <Aufklapper offen={abschnittOffen} gesperrt={gefiltert} umschalten={() => setZugeklappt((alt) => umschalten(alt, a.abschnitt))}>
                      {titel} <span className="font-normal text-gedaempft">({a.anzahl})</span>
                    </Aufklapper>
                  </th>
                </tr>
                {abschnittOffen &&
                  a.gruppen.slice(0, jahresStand.sichtbar).flatMap((g, nr) => {
                    if (g.jahr === null) return zeilen(a.abschnitt, titel, g.eintraege, g.zeilen);
                    const schluessel = `${a.abschnitt}:${g.jahr}`;
                    const offen = gefiltert || (nr === 0) !== umgeschaltet.has(schluessel);
                    return [
                      <tr key={g.jahr} className={ZWISCHENZEILE}>
                        <td colSpan={SPALTEN} className="p-0">
                          <Aufklapper
                            offen={offen}
                            gesperrt={gefiltert}
                            className="font-medium"
                            umschalten={() => {
                              setUmgeschaltet((alt) => umschalten(alt, schluessel));
                              brauche();
                            }}
                          >
                            {g.jahr} <span className="font-normal text-gedaempft">({g.anzahl})</span>
                          </Aufklapper>
                        </td>
                      </tr>,
                      ...(offen ? (g.eintraege.length === 0 && laedt ? [<Laedt key={`${g.jahr}-laedt`} />] : zeilen(schluessel, `${titel} ${g.jahr}`, g.eintraege, g.zeilen).map((z) => <JahrZeile key={`${g.jahr}-${z.key}`}>{z}</JahrZeile>)) : []),
                    ];
                  })}
                {abschnittOffen && mitJahren && a.gruppen.length > grenze && (
                  <tr className={cn(ZWISCHENZEILE, jahresStand.rest === 0 && "print:hidden")}>
                    <td colSpan={SPALTEN} className="p-0">
                      <div data-druck-text={nichtGedruckt(jahresStand.rest, "weiteres Jahr", "weitere Jahre") ?? ""} className="px-4 py-1" />
                      <div className="px-3 py-1.5">
                      <KlappKnopf
                        stand={{ ...jahresStand, knopf: jahresStand.rest > 0 ? `Weitere ${jahresStand.rest} ${jahresStand.rest === 1 ? "Jahr" : "Jahre"} anzeigen` : "Weniger Jahre anzeigen" }}
                        schritte={schritte[jahresSchluessel] ?? 0}
                        was={titel}
                        setze={(neu) => setSchritte((alt) => ({ ...alt, [jahresSchluessel]: neu }))}
                      />
                      </div>
                    </td>
                  </tr>
                )}
              </TabellenRumpf>
            );
          })}
        </Tabelle>
      )}
    </>
  );
}

function FilterZeile({ filter, setze, brauche, vorschau }: { filter: ListenFilter; setze: (f: ListenFilter) => void; brauche: () => void; vorschau: ListenVorschau<ListenDokument> }) {
  const vorhandene = new Set(vorschau.abschnitte.map((a) => a.abschnitt));
  return (
    <div role="search" aria-label="Dokumente filtern" className="mb-3 grid grid-cols-2 items-center gap-2 @2xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
      <div className="relative col-span-2 @2xl:col-span-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
        <Eingabefeld
          type="search"
          aria-label="Dokumente durchsuchen"
          placeholder="Titel, Kategorie oder Jahr"
          autoComplete="off"
          value={filter.suche}
          // Beim Hineintippen steht die ganze Liste dann schon bereit.
          onFocus={brauche}
          onChange={(e) => setze({ ...filter, suche: e.target.value })}
          className="pl-9 max-sm:text-base"
        />
      </div>
      <Auswahl
        aria-label="Abschnitt"
        leer="Alle Abschnitte"
        optionen={ABSCHNITTE.filter((a) => vorhandene.has(a)).map((a) => ({ wert: a, text: ABSCHNITT_TITEL[a] }))}
        value={filter.abschnitt}
        onChange={(e) => setze({ ...filter, abschnitt: e.target.value as Abschnitt | "" })}
      />
      <Auswahl
        aria-label="Jahr"
        leer="Alle Jahre"
        optionen={vorschau.jahre.map((j) => ({ wert: String(j), text: String(j) }))}
        value={filter.jahr === null ? "" : String(filter.jahr)}
        onChange={(e) => setze({ ...filter, jahr: e.target.value ? Number(e.target.value) : null })}
      />
      {vorschau.freigegebene && (
        <label className="col-span-2 flex items-center gap-2 text-sm @2xl:col-span-1">
          <input type="checkbox" checked={filter.nurFreigegebene} onChange={(e) => setze({ ...filter, nurFreigegebene: e.target.checked })} className="size-4 shrink-0 accent-akzent" />
          für Mieter freigegeben
        </label>
      )}
    </div>
  );
}

/** Überschrift eines Abschnitts oder Jahres als Knopf über die ganze Zeile. */
function Aufklapper({ offen, gesperrt, umschalten: klick, className, children }: { offen: boolean; gesperrt: boolean; umschalten: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-expanded={offen} disabled={gesperrt} onClick={klick} className={cn("flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm enabled:hover:bg-flaeche-2/50", className)}>
      <ChevronRight className={cn("size-4 shrink-0 text-gedaempft transition-transform", offen && "rotate-90")} aria-hidden />
      <span>{children}</span>
      {!offen && <span data-druck-text="nicht gedruckt" />}
    </button>
  );
}

/** Nur ein eigener Schlüssel je Jahr, ohne Element (die Zeilen bleiben Kinder der Tabelle). */
const JahrZeile = ({ children }: { children: React.ReactNode }) => <>{children}</>;

const Laedt = () => (
  <tr className={ZWISCHENZEILE}>
    <td colSpan={SPALTEN} role="status" className="px-4 py-3 text-sm text-gedaempft">
      Wird geladen …
    </td>
  </tr>
);

const Kasten = ({ children }: { children: React.ReactNode }) => <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-rand bg-flaeche px-4 py-6 text-sm text-gedaempft">{children}</div>;
