import { StatusAbzeichen, StatusFilterFeld, StatusFilterLeiste } from "@/components/ui/status-filter";
import { leseStatusFilter, STATUS_FILTER_BEZEICHNUNG } from "@/lib/objekt-status";
import { Building2, Home, ListFilter, MapPin, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { FormularLink } from "@/components/formular/formular-link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { filterMarken } from "@/lib/filter-marken";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { akteurFuerSeite } from "@/server/access/akteur";
import { objektAnlegen } from "@/server/access/objekt-anlegen";
import { formularSeite } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { einheitenText } from "@/lib/nutzung";
import { eigentuemerFilter } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Wohnobjekte" };

export default async function WohnobjekteSeite({ searchParams }: PageProps<"/wohnobjekte">) {
  const akteur = await akteurFuerSeite();
  const sp = (await searchParams) as Suchparameter;
  // Paket „kaufrechner“: Vorgabe nur Bestand; Kandidaten, Verworfene oder alle über `?status=`.
  const status = leseStatusFilter(parameter(sp, "status"));
  const [alle, eigentuemer, filter] = await Promise.all([
    listeWohnobjekte(akteur, status),
    listeEigentuemer(akteur),
    eigentuemerFilter(akteur, parameter(sp, "eigentuemer")),
  ]);
  // Filter „Eigentümer“ (Paket „eigentuemer“): Objekte, an denen er am Objekt oder an einer Einheit beteiligt ist.
  const liste = filter ? alle.filter((w) => filter.wohnobjektIds.has(w.id)) : alle;

  const anlegen = objektAnlegen(akteur, eigentuemer).darf ? (
    <>
      <FormularLink href={formularSeite("/wohnobjekte/neu", { art: "haus" })} icon="plus">
        Haus anlegen
      </FormularLink>
      <FormularLink href={"/wohnobjekte/neu"} variante="primaer" icon="plus">
        Wohnobjekt anlegen
      </FormularLink>
    </>
  ) : null;

  return (
    <>
      <Seitenkopf
        titel="Wohnobjekte"
        erklaerung="Gebäude und Grundstücke mit Hausverwaltung und ihren Einheiten (Wohnungen, Häuser, Stellplätze)."
        aktionen={alle.length > 0 || status !== "bestand" ? anlegen : null}
      />
      <FilterKlappe
        marken={filterMarken("/wohnobjekte", { status: status === "bestand" ? "" : status, eigentuemer: filter?.eigentuemer.id }, [
          status !== "bestand" && { name: "status", text: STATUS_FILTER_BEZEICHNUNG[status] },
          !!filter && { name: "eigentuemer", text: `Eigentümer: ${filter.eigentuemer.name}` },
        ])}
        vorweg={<StatusFilterLeiste pfad="/wohnobjekte" suche={sp} aktiv={status} className="mb-0" />}
      >
        {eigentuemer.length > 0 && alle.length > 0 && (
          <form method="get" action="/wohnobjekte" className="flex flex-wrap items-end gap-3">
            <StatusFilterFeld aktiv={status} />
            <EigentuemerFeld eigentuemer={eigentuemer} wert={filter?.eigentuemer.id ?? ""} className="flex min-w-48 flex-col gap-1.5 text-sm font-medium" />
            {filter && (
              <Link href="/wohnobjekte" className={buttonKlassen("geist", "klein")}>
                Filter zurücksetzen
              </Link>
            )}
            <button type="submit" className={buttonKlassen("primaer", "klein")}>
              <ListFilter aria-hidden />
              Anwenden
            </button>
          </form>
        )}
      </FilterKlappe>
      {alle.length > 0 && liste.length === 0 ? (
        <LeererZustand kompakt titel="Keine Wohnobjekte zu diesem Eigentümer." />
      ) : liste.length === 0 && status !== "bestand" ? (
        <LeererZustand
          kompakt
          titel="Keine Wohnobjekte mit diesem Status."
          text={
            <>
              Kaufkandidaten legen Sie unter <Verweis imText href="/kaufkandidaten">Kaufkandidaten</Verweis> an.
            </>
          }
        />
      ) : liste.length === 0 ? (
        <LeereListe
          lage={await ladeErsteSchritte(akteur)}
          icon={Building2}
          titel="Noch kein Wohnobjekt"
          text="Hierhin gehören die Häuser und Anlagen Ihres Bestands. Legen Sie zuerst das Wohnobjekt an, danach darin die Einheiten (Wohnungen, Häuser, Stellplätze) – oder ein selbstständiges Haus in einem Schritt."
          aktion={anlegen && <div className="flex flex-wrap justify-center gap-2">{anlegen}</div>}
        />
      ) : (
        <ul className="raster-karte items-stretch [--luecke:1rem]">
          {liste.map((w) => {
            const leer = w.anzahlWohnungen - w.anzahlVermietet - w.anzahlSelbstGenutzt;
            const nurHaus = w.arten.length === 1 && w.arten[0] === "HAUS";
            const Icon = nurHaus ? Home : Building2;
            return (
              <li key={w.id}>
                <ZeilenLink art="karte" href={`/wohnobjekte/${w.id}`} className="h-full">
                  <Karte className="flex h-full flex-col gap-4 p-5 transition-colors">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-akzent-weich text-akzent-weich-text">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-semibold tracking-tight">{w.name}</h2>
                        <StatusAbzeichen status={w.status} className="mt-1" />
                        <p className="mt-0.5 flex items-start gap-1.5 text-sm text-gedaempft">
                          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                          <span>
                            {w.strasse}, {w.plz} {w.ort}
                          </span>
                        </p>
                      </div>
                    </div>
                    <p className="flex items-center gap-1.5 text-sm text-gedaempft">
                      <Users className="size-3.5 shrink-0" aria-hidden />
                      {w.hausverwaltung?.name ?? "Keine Hausverwaltung"}
                      {!w.weg && <span className="text-gedaempft"> · ohne WEG</span>}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-rand pt-4 text-sm">
                      <span className="font-medium">{einheitenText(w.arten)}</span>
                      {w.anzahlWohnungen > 0 && (
                        <>
                          {w.anzahlVermietet > 0 && <Abzeichen ton="erfolg">{w.anzahlVermietet} vermietet</Abzeichen>}
                          {w.anzahlSelbstGenutzt > 0 && <Abzeichen>{w.anzahlSelbstGenutzt} selbst genutzt</Abzeichen>}
                          {leer > 0 && <Abzeichen ton="warnung">{leer} leer</Abzeichen>}
                        </>
                      )}
                    </div>
                  </Karte>
                </ZeilenLink>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
