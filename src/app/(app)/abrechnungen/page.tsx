import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Receipt } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { abrechnungFelder, abrechnungTitel, ART_OPTIONEN, mvText, STATUS_OPTIONEN } from "@/components/abrechnungen/felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { cn } from "@/lib/cn";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeOrte } from "@/server/dienste/dokumente";
import { legeAbrechnungAnAktion } from "./aktionen";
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
            "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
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

  let anlegen = null;
  if (schreiben) {
    const o = await listeOrte(akteur, { auchKandidaten: auchKandidaten(sp) });
    if (o.wohnungen.length > 0) {
      anlegen = (
        <AbrechnungDialog
          knopf="Abrechnung anlegen"
          knopfVariante="primaer"
          icon="plus"
          titel="Abrechnung anlegen"
          aktion={legeAbrechnungAnAktion}
          felder={abrechnungFelder({
            wohnungen: o.wohnungen.map((w) => ({ wert: w.id, text: `${w.wohnobjekt.name} · ${w.bezeichnung}` })),
            mietverhaeltnisse: o.mvs.map((m) => ({ wert: m.id, text: `${m.wohnung.bezeichnung} – ${mvText(m)}` })),
            hausgeld: o.abrechnungen
              .filter((a) => a.art === "HAUSGELD")
              .map((a) => ({ wert: a.id, text: `${abrechnungTitel(a)} – ${a.wohnung.bezeichnung}` })),
          })}
          werte={{ jahr: String(new Date().getFullYear() - 1) }}
          posten={[]}
          absenden="Anlegen"
        />
      );
    }
  }

  const jahre = [...new Set(abrechnungen.map((a) => a.jahr))];
  const gefiltert = Boolean(art || status);

  return (
    <>
      <Seitenkopf
        titel="Abrechnungen"
        beschreibung="Hausgeld von der Hausverwaltung und Nebenkosten an die Mieter, nach Jahr."
        aktionen={anlegen}
      />
      <KandidatenUmschalter pfad="/abrechnungen" suche={sp as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />
      {art !== "HAUSGELD" && <FristenKarte fristen={fristen} schreiben={schreiben} className="tabellenbreite mb-6" />}
      {/* Paket „navigation“: Die Art (Alle | Nebenkosten | Hausgeld) wählt die Reiterleiste über der Seite (`?art=`). */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
        <Filter titel="Status" name="status" optionen={STATUS_OPTIONEN} aktiv={status} andere={art ? { art } : {}} />
      </div>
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
