import { StatusFilterFeld, StatusFilterLeiste } from "@/components/ui/status-filter";
import { leseStatusFilter, STATUS_FILTER_BEZEICHNUNG } from "@/lib/objekt-status";
import { DoorOpen, ListFilter } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { qm, WohnungsTabelle } from "@/components/listen/wohnungs-tabelle";
import { Auswahl } from "@/components/ui/auswahl";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { listenHref, naechsteSortierung, parameter, sortierungText, type Suchparameter } from "@/lib/listen";
import {
  leseWohnungsParameter,
  WOHNUNG_STANDARD_SORTIERUNG,
  wohnungenFuerListe,
  wohnungsSummen,
  type WohnungSpalte,
} from "@/lib/wohnungs-liste";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { akteurFuerSeite } from "@/server/access/akteur";
import { eigentuemerFilter } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { listeWohnungenMitMietern } from "@/server/dienste/wohnungen";

export const metadata: Metadata = { title: "Einheiten" };

const BELEGUNG_OPTIONEN = [
  { wert: "vermietet", text: "vermietet" },
  { wert: "selbst", text: "selbst genutzt" },
  { wert: "leer", text: "leer (weder vermietet noch selbst genutzt)" },
];

const ART_OPTIONEN = [
  { wert: "WOHNUNG", text: "Wohnungen" },
  { wert: "HAUS", text: "Häuser" },
  { wert: "STELLPLATZ", text: "Stellplätze / Garagen" },
];

const SORTIER_OPTIONEN = [
  { wert: "objekt", text: "Wohnobjekt A–Z" },
  { wert: "bezeichnung", text: "Einheit A–Z" },
  { wert: "-flaeche", text: "Fläche, größte zuerst" },
  { wert: "flaeche", text: "Fläche, kleinste zuerst" },
  { wert: "mieter", text: "Mieter A–Z" },
];

export default async function WohnungenSeite({ searchParams }: PageProps<"/wohnungen">) {
  const akteur = await akteurFuerSeite();
  const sp = (await searchParams) as Suchparameter;
  // Paket „kaufrechner“: Vorgabe nur Bestand; Kandidaten, Verworfene oder alle über `?status=`.
  const objektStatus = leseStatusFilter(parameter(sp, "status"));
  const p = leseWohnungsParameter(sp);
  const [alle, objekte, eigentuemer, filter] = await Promise.all([
    listeWohnungenMitMietern(akteur, objektStatus),
    listeWohnobjekte(akteur, objektStatus),
    listeEigentuemer(akteur),
    eigentuemerFilter(akteur, parameter(sp, "eigentuemer")),
  ]);
  const objekt = objekte.find((o) => o.id === p.objekt);
  const params = { ...p, objekt: objekt ? p.objekt : "" };
  // Filter „Eigentümer“ (Paket „eigentuemer“): Einheiten mit wirksamem Anteil des gewählten Eigentümers.
  const liste = wohnungenFuerListe(filter ? alle.filter((w) => filter.wohnungIds.has(w.id)) : alle, params);
  const summen = wohnungsSummen(liste);
  const gefiltert = Boolean(params.objekt) || Boolean(params.art) || params.belegung !== "alle" || Boolean(filter);
  const sortText = sortierungText(params.sortierung);
  const standardSort = sortierungText(WOHNUNG_STANDARD_SORTIERUNG);
  const werte = { objekt: params.objekt, eigentuemer: filter?.eigentuemer.id ?? "", art: params.art, belegung: params.belegung, sort: sortText };
  const standard = { belegung: "alle", sort: standardSort };
  const sortHref = (spalte: WohnungSpalte) =>
    listenHref("/wohnungen", { ...werte, sort: sortierungText(naechsteSortierung(params.sortierung, spalte)) }, standard);
  const marken = filterMarken("/wohnungen", { ...werte, belegung: params.belegung === "alle" ? "" : params.belegung, sort: sortText === standardSort ? "" : sortText, status: objektStatus === "bestand" ? "" : objektStatus }, [
    objektStatus !== "bestand" && { name: "status", text: STATUS_FILTER_BEZEICHNUNG[objektStatus] },
    !!objekt && { name: "objekt", text: `Wohnobjekt: ${objekt.name}` },
    !!filter && { name: "eigentuemer", text: `Eigentümer: ${filter.eigentuemer.name}` },
    params.art !== "" && { name: "art", text: filterText("Art", ART_OPTIONEN, params.art) },
    params.belegung !== "alle" && { name: "belegung", text: filterText("Nutzung", BELEGUNG_OPTIONEN, params.belegung) },
  ]);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  // Paket „ansicht“: ohne Vermietung keine Mieter in der Liste
  const mitMieter = sichtbarFuer(akteur)("mietverhaeltnisse");
  const sortOptionen = SORTIER_OPTIONEN.some((o) => o.wert === sortText)
    ? SORTIER_OPTIONEN.filter((o) => mitMieter || o.wert !== "mieter" || sortText === "mieter")
    : [...SORTIER_OPTIONEN, { wert: sortText, text: "wie in der Tabelle gewählt" }];

  if (alle.length === 0 && objektStatus === "bestand") {
    return (
      <>
        <Seitenkopf titel="Einheiten" erklaerung="Alle Wohnungen, Häuser und Stellplätze über alle Wohnobjekte." />
        <LeereListe
          lage={await ladeErsteSchritte(akteur)}
          voraussetzung="objekt"
          icon={DoorOpen}
          titel="Noch keine Einheit"
          text="Hierhin gehören alle Wohnungen, Häuser und Stellplätze. Einheiten legen Sie im jeweiligen Wohnobjekt an, ein selbstständiges Haus direkt unter Wohnobjekte."
          aktion={
            <Link href="/wohnobjekte" className={buttonKlassen("primaer")}>
              Zu den Wohnobjekten
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <Seitenkopf
        titel="Einheiten"
        erklaerung="Alle Wohnungen, Häuser und Stellplätze über alle Wohnobjekte, mit der heutigen Nutzung. Neue Einheiten legen Sie im Wohnobjekt an."
      />
      <div>
          <FilterKlappe marken={marken} vorweg={<StatusFilterLeiste pfad="/wohnungen" suche={sp} aktiv={objektStatus} name="status" className="mb-0" />}>
          <form method="get" action="/wohnungen" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end">
            <StatusFilterFeld aktiv={objektStatus} name="status" />
            <OrtsFeld beschriftung="Wohnobjekt" name="objekt" optionen={objekte.map((o) => ({ wert: o.id, text: o.name }))} titel="Wohnobjekt wählen" leer="Alle Objekte" sofort defaultValue={params.objekt} />
            <EigentuemerFeld eigentuemer={eigentuemer} wert={filter?.eigentuemer.id ?? ""} className={feld} />
            <label className={feld}>
              Art
              <Auswahl name="art" optionen={ART_OPTIONEN} leer="alle" defaultValue={params.art} />
            </label>
            <label className={feld}>
              Nutzung
              <Auswahl name="belegung" optionen={BELEGUNG_OPTIONEN} leer="alle" defaultValue={params.belegung === "alle" ? "" : params.belegung} />
            </label>
            <label className={feld}>
              Sortierung
              <Auswahl name="sort" optionen={sortOptionen} defaultValue={sortText} />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2 lg:col-span-1">
              {gefiltert && (
                <Link href="/wohnungen" className={buttonKlassen("geist", "klein")}>
                  Filter zurücksetzen
                </Link>
              )}
              <button type="submit" className={buttonKlassen("primaer", "klein")}>
                <ListFilter aria-hidden />
                Anwenden
              </button>
            </div>
          </form>
          </FilterKlappe>
        <p className="mb-3 text-sm text-gedaempft" aria-live="polite">
          <span className="font-medium text-text">
            {summen.anzahl} {summen.anzahl === 1 ? "Einheit" : "Einheiten"}
          </span>
          {gefiltert && " (gefiltert)"}
          {summen.anzahl > 0 && (
            <>
              {` · davon ${summen.vermietet} vermietet, ${summen.selbst > 0 ? `${summen.selbst} selbst genutzt, ` : ""}${summen.leer} leer · `}
              {qm(summen.flaecheQm)} Wohnfläche
              {summen.ohneFlaeche > 0 && ` (${summen.ohneFlaeche} ohne Angabe)`}
            </>
          )}
        </p>
        {liste.length === 0 ? (
          <LeererZustand kompakt icon={DoorOpen} titel="Keine Einheiten zu diesem Filter." />
        ) : (
          <WohnungsTabelle wohnungen={liste} sortierung={params.sortierung} sortHref={sortHref} mitMieter={mitMieter} />
        )}
      </div>
    </>
  );
}
