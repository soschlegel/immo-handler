import { leseStatusFilter, STATUS_FILTER_BEZEICHNUNG } from "@/lib/objekt-status";
import { ListFilter, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MIET_STATUS, MieterTabelle } from "@/components/listen/mieter-tabelle";
import { Auswahl } from "@/components/ui/auswahl";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { heute as heuteBerechnen } from "@/lib/datum";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { listenHref, naechsteSortierung, parameter, sortierungText, type Suchparameter } from "@/lib/listen";
import {
  leseMieterParameter,
  MIETER_STANDARD_SORTIERUNG,
  MIETER_STANDARD_STATUS,
  mietverhaeltnisseFuerListe,
  zaehleStatus,
  type MieterSpalte,
} from "@/lib/mieter-liste";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { akteurFuerSeite } from "@/server/access/akteur";
import { listeMietverhaeltnisse } from "@/server/dienste/mietverhaeltnisse";
import { mietkontenKurz } from "@/server/dienste/mietkonto";
import { eigentuemerFilter } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { Verweis } from "@/components/ui/verweis";

export const metadata: Metadata = { title: "Mieter" };

const SORTIER_OPTIONEN = [
  { wert: "mieter", text: "Mieter A–Z" },
  { wert: "wohnung", text: "Einheit A–Z" },
  { wert: "-beginn", text: "Neueste zuerst" },
  { wert: "beginn", text: "Älteste zuerst" },
];

export default async function MieterSeite({ searchParams }: PageProps<"/mieter">) {
  const akteur = await akteurFuerSeite();
  const sp = (await searchParams) as Suchparameter;
  // Paket „kaufrechner“: Vorgabe nur Bestand; Kandidaten, Verworfene oder alle über `?objektstatus=`.
  const objektStatus = leseStatusFilter(parameter(sp, "objektstatus"));
  const p = leseMieterParameter(sp);
  const [alleRoh, objekte, eigentuemer, filter] = await Promise.all([
    listeMietverhaeltnisse(akteur, { status: objektStatus }),
    listeWohnobjekte(akteur, objektStatus),
    listeEigentuemer(akteur),
    eigentuemerFilter(akteur, parameter(sp, "eigentuemer")),
  ]);
  const heute = heuteBerechnen();
  const params = { ...p, objekt: objekte.some((o) => o.id === p.objekt) ? p.objekt : "" };
  // Filter „Eigentümer“ (Paket „eigentuemer“): Mietverhältnisse in Einheiten mit wirksamem Anteil.
  const alle = filter ? alleRoh.filter((m) => filter.wohnungIds.has(m.wohnung.id)) : alleRoh;
  // Paket „mietkonto“: Kurzfassung der Konten (gesammelt), Filter „mit Rückstand“.
  const konten = await mietkontenKurz(akteur, alle.map((m) => m.id));
  const liste = mietverhaeltnisseFuerListe(alle, params, heute)
    .map((mv) => ({ ...mv, konto: konten.get(mv.id) ?? null }))
    .filter((mv) => params.konto !== "rueckstand" || (mv.konto?.rueckstandCent ?? 0) > 0);
  const zahl = zaehleStatus(alle, heute);
  const statusOptionen = [
    { wert: "aktuell", text: `aktuelle (${zahl.aktuell})` },
    { wert: "frueher", text: `frühere (${zahl.frueher})` },
    { wert: "kuenftig", text: `künftige (${zahl.kuenftig})` },
    { wert: "alle", text: `alle (${alle.length})` },
  ];
  const sortText = sortierungText(params.sortierung);
  const werte = { status: params.status, objekt: params.objekt, eigentuemer: filter?.eigentuemer.id ?? "", name: params.name, konto: params.konto, sort: sortText };
  const standard = { status: MIETER_STANDARD_STATUS, konto: "alle", sort: sortierungText(MIETER_STANDARD_SORTIERUNG) };
  const sortHref = (spalte: MieterSpalte) =>
    listenHref("/mieter", { ...werte, sort: sortierungText(naechsteSortierung(params.sortierung, spalte)) }, standard);
  const gefiltert = params.status !== MIETER_STANDARD_STATUS || Boolean(params.objekt) || Boolean(params.name) || Boolean(filter) || params.konto !== "alle";
  const marken = filterMarken("/mieter", { ...Object.fromEntries(Object.entries(werte).filter(([k, v]) => v !== standard[k as keyof typeof standard])), objektstatus: objektStatus === "bestand" ? "" : objektStatus }, [
    params.status !== MIETER_STANDARD_STATUS && { name: "status", text: filterText("Status", statusOptionen, params.status) },
    params.konto !== "alle" && { name: "konto", text: "mit Rückstand" },
    params.objekt !== "" && { name: "objekt", text: filterText("Wohnobjekt", objekte.map((o) => ({ wert: o.id, text: o.name })), params.objekt) },
    !!filter && { name: "eigentuemer", text: `Eigentümer: ${filter.eigentuemer.name}` },
    params.name !== "" && { name: "name", text: `Name: ${params.name}` },
  ]);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  const sortOptionen = SORTIER_OPTIONEN.some((o) => o.wert === sortText)
    ? SORTIER_OPTIONEN
    : [...SORTIER_OPTIONEN, { wert: sortText, text: "wie in der Tabelle gewählt" }];
  const statusText = params.status === "alle" ? "" : ` (${MIET_STATUS[params.status].text})`;

  if (alleRoh.length === 0 && objektStatus === "bestand") {
    return (
      <>
        <Seitenkopf titel="Mieter" erklaerung="Alle Mietverhältnisse über alle Einheiten." />
        <LeereListe
          lage={await ladeErsteSchritte(akteur)}
          voraussetzung="einheit"
          icon={Users}
          titel="Noch kein Mietverhältnis"
          text="Hierhin gehören die Mietverhältnisse mit ihren Mietern und dem Stand des Mietkontos. Sie entstehen in der jeweiligen Einheit im Reiter Vermietung."
          aktion={
            <Link href="/wohnungen" className={buttonKlassen("primaer")}>
              Zu den Einheiten
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <Seitenkopf
        titel="Mieter"
        erklaerung="Wer wann in welcher Einheit gewohnt hat: eine Zeile je Mietverhältnis. Neue Mietverhältnisse legen Sie in der Einheit an."
      />
      {/* Paket „navigation“: kein Filter Bestand/Kandidaten/Verworfen bei Mietern; ältere Adressen mit `?objektstatus=` gelten weiter. */}
      {objektStatus !== "bestand" && (
        <p className="-mt-2 mb-4 text-sm text-gedaempft">
          Gezeigt: {STATUS_FILTER_BEZEICHNUNG[objektStatus]} ·{" "}
          <Verweis imText href="/mieter">nur Bestand zeigen</Verweis>
        </p>
      )}
      <div>
        <FilterKlappe marken={marken}>
          <form method="get" action="/mieter" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(6,minmax(0,1fr))_auto] lg:items-end">
            {objektStatus !== "bestand" && <input type="hidden" name="objektstatus" value={objektStatus} />}
            <label className={feld}>
              Status
              <Auswahl name="status" optionen={statusOptionen} defaultValue={params.status} />
            </label>
            <label className={feld}>
              Mietkonto
              <Auswahl
                name="konto"
                optionen={[
                  { wert: "alle", text: "alle" },
                  { wert: "rueckstand", text: "mit Rückstand" },
                ]}
                defaultValue={params.konto}
              />
            </label>
            <OrtsFeld beschriftung="Wohnobjekt" name="objekt" optionen={objekte.map((o) => ({ wert: o.id, text: o.name }))} titel="Wohnobjekt wählen" leer="Alle Objekte" sofort defaultValue={params.objekt} />
            <EigentuemerFeld eigentuemer={eigentuemer} wert={filter?.eigentuemer.id ?? ""} className={feld} />
            <label className={feld}>
              Name
              <Eingabefeld type="search" name="name" defaultValue={params.name} maxLength={100} placeholder="z. B. Müller" autoComplete="off" />
            </label>
            <label className={feld}>
              Sortierung
              <Auswahl name="sort" optionen={sortOptionen} defaultValue={sortText} />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2 lg:col-span-1">
              {gefiltert && (
                <Link href="/mieter" className={buttonKlassen("geist", "klein")}>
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
        <p className="mb-3 text-sm text-gedaempft">
          <span className="font-medium text-text">
            {liste.length} {liste.length === 1 ? "Mietverhältnis" : "Mietverhältnisse"}
          </span>
          {statusText}
          {(params.objekt || params.name || params.konto !== "alle") && " (gefiltert)"}
        </p>
        {liste.length === 0 ? (
          <LeererZustand
            kompakt
            icon={Users}
            titel={
              <>
                Keine Mietverhältnisse zu diesem Filter.
                {params.status !== "alle" && (
                  <>
                    {" "}
                    <Verweis imText href={listenHref("/mieter", { ...werte, status: "alle" }, standard)}>Alle anzeigen</Verweis>
                  </>
                )}
              </>
            }
          />
        ) : (
          <MieterTabelle eintraege={liste} sortierung={params.sortierung} sortHref={sortHref} />
        )}
      </div>
    </>
  );
}
