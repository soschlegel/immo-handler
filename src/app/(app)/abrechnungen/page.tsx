import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Receipt } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularLink } from "@/components/formular/formular-link";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { ART_OPTIONEN, STATUS_OPTIONEN } from "@/components/abrechnungen/felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { cn } from "@/lib/cn";
import { formularSeite } from "@/lib/formular/adresse";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeOrte } from "@/server/dienste/dokumente";
import { FristenKarte } from "@/components/nebenkosten/fristen-karte";
import { nebenkostenFristen } from "@/server/dienste/nebenkosten-fristen";

export const metadata: Metadata = { title: "Abrechnungen" };

function Filter({
  titel,
  name,
  optionen,
  aktiv,
  andere,
}: {
  titel: string;
  name: string;
  optionen: { wert: string; text: string }[];
  aktiv: string;
  andere: Record<string, string>;
}) {
  const href = (wert: string) => {
    const p = new URLSearchParams({ ...andere, ...(wert ? { [name]: wert } : {}) });
    const s = p.toString();
    return s ? `/abrechnungen?${s}` : "/abrechnungen";
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={titel}>
      <span className="mr-1 text-xs font-medium text-gedaempft">{titel}</span>
      {[{ wert: "", text: "Alle" }, ...optionen].map((o) => (
        <Link
          key={o.wert}
          href={href(o.wert)}
          aria-current={aktiv === o.wert ? "true" : undefined}
          className={cn(
            "inline-flex items-center rounded-full border px-2.5 py-1 text-xs max-sm:min-h-10 max-sm:px-3 font-medium transition-colors",
            aktiv === o.wert
              ? "border-akzent bg-akzent-weich text-akzent-weich-text"
              : "border-rand text-gedaempft hover:border-rand-stark hover:text-text",
          )}
        >
          {o.text}
        </Link>
      ))}
    </div>
  );
}

export default async function AbrechnungenSeite({ searchParams }: PageProps<"/abrechnungen">) {
  const sp = await searchParams;
  const art = typeof sp.art === "string" && ART_OPTIONEN.some((o) => o.wert === sp.art) ? sp.art : "";
  const status = typeof sp.status === "string" && STATUS_OPTIONEN.some((o) => o.wert === sp.status) ? sp.status : "";
  const akteur = await akteurFuerSeite();
  const [abrechnungen, fristen] = await Promise.all([listeAbrechnungen(akteur, { art, status }), nebenkostenFristen(akteur)]);
  const schreiben = darfSchreiben(akteur);
  const kandidaten = auchKandidaten(sp);
  const filter = new URLSearchParams({ ...(art ? { art } : {}), ...(status ? { status } : {}) }).toString();

  let anlegen = null;
  if (schreiben) {
    const o = await listeOrte(akteur, { auchKandidaten: auchKandidaten(sp) });
    if (o.wohnungen.length > 0) {
      anlegen = (
        <FormularLink href={formularSeite("/abrechnungen/neu", { kandidaten: auchKandidaten(sp) ? "1" : null }, filter ? `/abrechnungen?${filter}` : undefined)} variante="primaer" icon="plus">
          Abrechnung anlegen
        </FormularLink>
      );
    }
  }

  const jahre = [...new Set(abrechnungen.map((a) => a.jahr))];
  const gefiltert = Boolean(art || status);

  return (
    <>
      <Seitenkopf
        titel="Abrechnungen"
        erklaerung="Hausgeld von der Hausverwaltung und Nebenkosten an die Mieter, nach Jahr."
        aktionen={anlegen}
      />
      {art !== "HAUSGELD" && sichtbarFuer(akteur)("nebenkosten") && <FristenKarte fristen={fristen} schreiben={schreiben} className="tabellenbreite mb-6" />}
      {/* Paket „navigation“: Die Art (Alle | Nebenkosten | Hausgeld) wählt die Reiterleiste über der Seite (`?art=`). */}
      <FilterKlappe
        className="sm:mb-6"
        marken={filterMarken("/abrechnungen", { art, status, kandidaten: kandidaten ? "1" : "" }, [
          status !== "" && { name: "status", text: filterText("Status", STATUS_OPTIONEN, status) },
          kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
        ])}
        vorweg={
          <>
            <KandidatenUmschalter pfad="/abrechnungen" suche={sp as Record<string, string | string[] | undefined>} className="self-start" />
            <Filter titel="Status" name="status" optionen={STATUS_OPTIONEN} aktiv={status} andere={art ? { art } : {}} />
          </>
        }
      />
      {abrechnungen.length === 0 && gefiltert ? (
        <LeererZustand icon={Receipt} titel="Keine Abrechnung passt zum Filter" />
      ) : abrechnungen.length === 0 ? (
        <LeereListe
          lage={await ladeErsteSchritte(akteur)}
          voraussetzung="einheit"
          icon={Receipt}
          titel="Noch keine Abrechnung"
          text="Hierhin gehören das Hausgeld von der Hausverwaltung und die Nebenkostenabrechnungen an die Mieter, nach Jahr. Sie entstehen hier oder an der Einheit im Reiter Geld."
          aktion={anlegen}
        />
      ) : (
        <div className="space-y-8">
          {jahre.map((jahr) => (
            <section key={jahr} aria-labelledby={`jahr-${jahr}`}>
              <h2 id={`jahr-${jahr}`} className="mb-3 text-base font-semibold tracking-tight tabular-nums">
                {jahr}
              </h2>
              <AbrechnungsTabelle abrechnungen={abrechnungen.filter((a) => a.jahr === jahr)} mitWohnung />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
