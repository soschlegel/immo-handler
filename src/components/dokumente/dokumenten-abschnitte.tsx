"use client";

// Tabelle der Dokumente eines Orts (Paket „dokumente2“): in Abschnitten, Abrechnungen und Rechnungen je Jahr (neuestes offen), ältere
// Fassungen eingeklappt; ab zehn Dokumenten mit Suche und Filtern. Die Regeln stehen in `src/lib/dokumente/`. An einer
// Abrechnung (`gegliedert={false}`) eine Liste in der Reihenfolge der Rollen, ebenfalls mit eingeklappten Fassungen.

import { ChevronRight, Download, FileImage, FileText, Mail, Search } from "lucide-react";
import { useId, useState } from "react";
import { aendereDokumentAktion } from "@/app/(app)/dokumente/aktionen";
import { EintragMarke } from "@/components/formular/detailfeld";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Klapptext } from "@/components/ui/klapptext";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle, ZWISCHENZEILE } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { istRolle, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { cn } from "@/lib/cn";
import { datumZuEingabe, heute } from "@/lib/datum";
import type { OrtArt } from "@/lib/dokument-ort";
import { ABSCHNITT_TITEL, ABSCHNITTE, type Abschnitt } from "@/lib/dokumente/abschnitt";
import { standVon, type DokumentEintrag } from "@/lib/dokumente/eintrag";
import { fassungenText, gruppiereFassungen, type Fassungen } from "@/lib/dokumente/fassungen";
import { FILTER_AB, filtere, gliedere, istGefiltert, jahreIn, OHNE_FILTER } from "@/lib/dokumente/liste";
import type { TitelVorschlag } from "@/lib/dokumente/titel";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { groesseText, KATEGORIE_BEZEICHNUNG, KI_STATUS } from "./felder";

export interface ListenDokument extends DokumentEintrag {
  version: number;
  notiz: string | null;
  kiStatus: string;
  /** Schreiben einer Nebenkostenabrechnung in der Liste des Mietverhältnisses (liegt an der Abrechnung) */
  anAbrechnung: { id: string; jahr: number } | null;
  /** gesetzt, wenn der Titel nach Dateiname aussieht */
  titelVorschlag: TitelVorschlag | null;
  /** Paket „mailversand“: Versandvermerke als Text */
  versand?: string[];
}

const SPALTEN = 5;
const tag = (datum: string | null) => datum?.split("-").reverse().join(".") ?? "–";
const DATEI_ART: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP", "image/tiff": "TIFF", "text/plain": "Text" };

export function DokumentenAbschnitte({ dokumente, ortArt, schreiben, gegliedert }: { dokumente: ListenDokument[]; ortArt: OrtArt; schreiben: boolean; gegliedert: boolean }) {
  const basis = useId();
  const [filter, setFilter] = useState(OHNE_FILTER);
  /** Jahre („abrechnungen:2024“), die vom Ausgangsstand (neuestes offen) abweichen */
  const [umgeschaltet, setUmgeschaltet] = useState<ReadonlySet<string>>(new Set());
  const gefiltert = istGefiltert(filter);
  const treffer = filtere(dokumente, filter);
  const abschnitte = gegliedert ? gliedere(treffer) : [];
  const alleJahre = jahreIn(dokumente);
  const vorhandene = new Set(gliedere(dokumente).map((a) => a.abschnitt));
  const schalte = (jahr: string) =>
    setUmgeschaltet((alt) => {
      const neu = new Set(alt);
      if (!neu.delete(jahr)) neu.add(jahr);
      return neu;
    });
  const eintrag = (f: Fassungen<ListenDokument>) => <Eintrag key={f.neueste.id} f={f} ortArt={ortArt} schreiben={schreiben} />;

  return (
    <>
      {gegliedert && dokumente.length >= FILTER_AB && (
        <div role="search" aria-label="Dokumente filtern" className="mb-3 grid grid-cols-2 items-center gap-2 @2xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <div className="relative col-span-2 @2xl:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
            <Eingabefeld
              type="search"
              aria-label="Dokumente durchsuchen"
              placeholder="Titel, Kategorie oder Jahr"
              autoComplete="off"
              value={filter.suche}
              onChange={(e) => setFilter({ ...filter, suche: e.target.value })}
              className="pl-9 max-sm:text-base"
            />
          </div>
          <Auswahl
            aria-label="Abschnitt"
            leer="Alle Abschnitte"
            optionen={ABSCHNITTE.filter((a) => vorhandene.has(a)).map((a) => ({ wert: a, text: ABSCHNITT_TITEL[a] }))}
            value={filter.abschnitt}
            onChange={(e) => setFilter({ ...filter, abschnitt: e.target.value as Abschnitt | "" })}
          />
          <Auswahl
            aria-label="Jahr"
            leer="Alle Jahre"
            optionen={alleJahre.map((j) => ({ wert: String(j), text: String(j) }))}
            value={filter.jahr === null ? "" : String(filter.jahr)}
            onChange={(e) => setFilter({ ...filter, jahr: e.target.value ? Number(e.target.value) : null })}
          />
          {dokumente.some((d) => d.fuerMieter) && (
            <label className="col-span-2 flex items-center gap-2 text-sm @2xl:col-span-1">
              <input type="checkbox" checked={filter.nurFreigegebene} onChange={(e) => setFilter({ ...filter, nurFreigegebene: e.target.checked })} className="size-4 shrink-0 accent-akzent" />
              für Mieter freigegeben
            </label>
          )}
        </div>
      )}
      {treffer.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rand bg-flaeche px-4 py-6 text-sm text-gedaempft">
          <span role="status">Kein Dokument passt zum Filter.</span>
          <Button type="button" variante="sekundaer" groesse="klein" onClick={() => setFilter(OHNE_FILTER)}>
            Filter zurücksetzen
          </Button>
        </div>
      ) : (
        <Tabelle karten>
          <TabellenKopf>
            <tr>
              <KopfZelle>Dokument</KopfZelle>
              <KopfZelle className={spalte("dokumente", "datum")}>Datum</KopfZelle>
              <KopfZelle className={spalte("dokumente", "kategorie")}>Kategorie</KopfZelle>
              <KopfZelle className={spalte("dokumente", "ki")}>KI</KopfZelle>
              <KopfZelle rechts>
                <span className="sr-only">Herunterladen</span>
              </KopfZelle>
            </tr>
          </TabellenKopf>
          {!gegliedert && <TabellenRumpf>{gruppiereFassungen(treffer).map(eintrag)}</TabellenRumpf>}
          {abschnitte.map((a, i) => (
            <TabellenRumpf key={a.abschnitt} data-abschnitt={a.abschnitt} aria-labelledby={`${basis}-${a.abschnitt}`} className={cn(i > 0 && "border-t border-rand")}>
              <tr className={cn(ZWISCHENZEILE, "bg-flaeche-2/60")}>
                <th id={`${basis}-${a.abschnitt}`} scope="rowgroup" colSpan={SPALTEN} className="px-4 py-2 text-left text-sm font-semibold">
                  {ABSCHNITT_TITEL[a.abschnitt]} <span className="font-normal text-gedaempft">({a.anzahl})</span>
                </th>
              </tr>
              {a.gruppen.flatMap((g, nr) => {
                if (g.jahr === null) return g.eintraege.map(eintrag);
                const jahr = g.jahr;
                const schluessel = `${a.abschnitt}:${jahr}`;
                const offen = gefiltert || (nr === 0) !== umgeschaltet.has(schluessel);
                return [
                  <tr key={jahr} className={ZWISCHENZEILE}>
                    <td colSpan={SPALTEN} className="p-0">
                      <button
                        type="button"
                        aria-expanded={offen}
                        disabled={gefiltert}
                        onClick={() => schalte(schluessel)}
                        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-medium enabled:hover:bg-flaeche-2/50"
                      >
                        <ChevronRight className={cn("size-4 shrink-0 text-gedaempft transition-transform", offen && "rotate-90")} aria-hidden />
                        {jahr} <span className="font-normal text-gedaempft">({g.anzahl})</span>
                      </button>
                    </td>
                  </tr>,
                  ...(offen ? g.eintraege.map(eintrag) : []),
                ];
              })}
            </TabellenRumpf>
          ))}
        </Tabelle>
      )}
    </>
  );
}

/** Die neueste Fassung als Zeile; ältere erscheinen darunter eingerückt, wenn aufgeklappt. */
function Eintrag({ f, ortArt, schreiben }: { f: Fassungen<ListenDokument>; ortArt: OrtArt; schreiben: boolean }) {
  const [offen, setOffen] = useState(false);
  const { neueste, aeltere } = f;
  const freigegeben = aeltere.filter((d) => d.fuerMieter).length;
  return (
    <>
      <DokumentZeile d={neueste} ortArt={ortArt} schreiben={schreiben}>
        {aeltere.length > 0 && (
          <button
            type="button"
            aria-expanded={offen}
            onClick={() => setOffen(!offen)}
            className="-ml-1 mt-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 text-left text-xs font-medium text-akzent hover:underline"
          >
            <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", offen && "rotate-90")} aria-hidden />
            {fassungenText(aeltere.length)}
            {freigegeben > 0 && ` (${freigegeben} für Mieter freigegeben)`}
          </button>
        )}
      </DokumentZeile>
      {offen && aeltere.map((d) => <DokumentZeile key={d.id} d={d} ortArt={ortArt} schreiben={schreiben} aeltere />)}
    </>
  );
}

function DokumentZeile({ d, ortArt, schreiben, aeltere = false, children }: { d: ListenDokument; ortArt: OrtArt; schreiben: boolean; aeltere?: boolean; children?: React.ReactNode }) {
  const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
  const ki = KI_STATUS[d.kiStatus];
  const stand = standVon({ ...d, fuerMieter: false });
  const kategorie = KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie;
  return (
    <Zeile data-dokument={d.id} data-fassung={aeltere ? "aeltere" : undefined}>
      <Zelle className={cn("w-full max-w-0", aeltere && "pl-10")}>
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
          <div className="min-w-0 flex-1">
            <EintragMarke name={`dokument-zeile:${d.id}`} />
            <ZeilenLink href={`/dokumente/${d.id}`} title={d.titel} className="[overflow-wrap:anywhere]">
              {/* innen gekürzt: Der Link hat in Karten Innenabstand, dort schiene sonst die dritte Zeile durch. */}
              <span className="line-clamp-2">{d.titel}</span>
            </ZeilenLink>
            <span className="block text-xs text-gedaempft" title={d.dateiname}>
              {d.datum && <span className={stattSpalte("dokumente", "datum")}>{tag(d.datum)} · </span>}
              <span className={stattSpalte("dokumente", "kategorie")}>{kategorie} · </span>
              {DATEI_ART[d.mimeTyp] ?? "Datei"}, {groesseText(d.groesse)}
            </span>
            {(istRolle(d.abrechnungsRolle) || d.fuerMieter || stand.length > 0 || d.geschuetzt || d.loeschenAb) && (
              <span className="mt-1 flex flex-wrap gap-1.5">
                {istRolle(d.abrechnungsRolle) && <Abzeichen ton="neutral">{ROLLE_BEZEICHNUNG[d.abrechnungsRolle]}</Abzeichen>}
                {stand.map((s) => (
                  <Abzeichen key={s.text} ton={s.ton}>
                    {s.text}
                  </Abzeichen>
                ))}
                {d.geschuetzt && <Abzeichen ton="neutral">geschützt</Abzeichen>}
                {d.loeschenAb && <Abzeichen ton={d.loeschenAb <= datumZuEingabe(heute()) ? "fehler" : "neutral"}>zu löschen ab {tag(d.loeschenAb)}</Abzeichen>}
                {d.fuerMieter && <Abzeichen ton="akzent">{freigabeBezeichnung(ortArt)}</Abzeichen>}
              </span>
            )}
            {d.anAbrechnung && (
              <span className="block text-xs text-gedaempft">liegt an der Nebenkostenabrechnung {d.anAbrechnung.jahr}</span>
            )}
            {d.versand?.map((v) => (
              <span key={v} className="mt-0.5 flex items-start gap-1.5 text-xs text-gedaempft" data-versandvermerk>
                <Mail className="mt-0.5 size-3 shrink-0" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{v}</span>
              </span>
            ))}
            {d.notiz && <Klapptext text={d.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
            {schreiben && d.titelVorschlag && <TitelHinweis d={d} vorschlag={d.titelVorschlag} />}
            {children}
          </div>
        </div>
      </Zelle>
      <Zelle className={cn(spalte("dokumente", "datum"), "text-gedaempft tabular-nums")}>{tag(d.datum)}</Zelle>
      <Zelle className={cn(spalte("dokumente", "kategorie"), "whitespace-nowrap text-gedaempft")}>{kategorie}</Zelle>
      <Zelle className={spalte("dokumente", "ki")}>{d.kiStatus !== "KEINE" && ki ? <Abzeichen ton={ki.ton}>{ki.text}</Abzeichen> : null}</Zelle>
      <Zelle rechts className={cn(AKTIONS_ZELLE, "w-12 align-middle")}>
        {(!d.geschuetzt || schreiben) && (
          <a
            href={`/api/dokumente/${d.id}/datei?download=1`}
            aria-label={`${d.titel} herunterladen`}
            className="-my-2 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
          >
            <Download className="size-4" aria-hidden />
          </a>
        )}
      </Zelle>
    </Zeile>
  );
}

/** Der Titel ist wohl ein Dateiname: Vorschlag ansehen, ändern, speichern – einzeln, nie von selbst. */
function TitelHinweis({ d, vorschlag }: { d: ListenDokument; vorschlag: TitelVorschlag }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gedaempft">
      <span>Titel sieht nach Dateiname aus</span>
      <span className="my-1">
      <FormularDialog
        knopf="Titel vorschlagen"
        knopfVariante="geist"
        titel="Titel vorschlagen"
        beschreibung={`Bisher „${d.titel}“. Der Vorschlag gilt erst mit „Speichern“ und lässt sich vorher ändern; die Datei bleibt, wie sie ist.`}
        aktion={aendereDokumentAktion}
        felder={[{ name: "titel", beschriftung: "Titel", pflicht: true, breit: true, hinweis: vorschlag.zweiter ? `Oder wie die Datei: „${vorschlag.zweiter}“` : undefined }]}
        werte={{ titel: vorschlag.titel }}
        versteckt={{ id: d.id, baseVersion: String(d.version), kategorie: d.kategorie, datum: d.datum ?? "", notiz: d.notiz ?? "" }}
      />
      </span>
    </div>
  );
}
