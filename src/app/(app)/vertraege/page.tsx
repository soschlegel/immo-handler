import { auchKandidaten, KandidatenFeld, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { ListFilter } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buchungsOptionen } from "@/components/finanzen/felder";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { KATEGORIE_OPTIONEN } from "@/components/vertraege/felder";
import { VertragDialog } from "@/components/vertraege/vertrag-dialog";
import { VertragsListe } from "@/components/vertraege/vertrags-liste";
import { formatiereEuro } from "@/lib/geld";
import { VERTRAEGE_TITEL } from "@/lib/vertraege";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { leseVertragsFilter, listeVertraege, type VertragsFilter } from "@/server/dienste/vertraege";
import { legeVertragAnAktion } from "./aktionen";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { FilterKlappe } from "@/components/ui/filter-klappe";

export const metadata: Metadata = { title: VERTRAEGE_TITEL };

type Suche = Record<string, string | string[] | undefined>;

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 100) : "";
}

export default async function VertraegeSeite({ searchParams }: PageProps<"/vertraege">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const schreiben = darfSchreiben(akteur);
  const werte = { kategorie: wert(s, "kategorie"), ort: wert(s, "ort"), handeln: wert(s, "handeln") === "ja" ? "ja" : "" };
  let filter: VertragsFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseVertragsFilter({ ...werte, seite: wert(s, "seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const kandidaten = auchKandidaten(s);
  const [liste, auswahl] = await Promise.all([listeVertraege(akteur, filter), finanzAuswahl(akteur, undefined, { auchKandidaten: kandidaten })]);
  const optionen = buchungsOptionen(auswahl);
  const gefiltert = Object.values(werte).some(Boolean);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";

  const orte = [...optionen.orte, { wert: "ohne", text: "übergreifend (ohne Ort)" }];
  const marken = filterMarken("/vertraege", { ...werte, kandidaten: kandidaten ? "1" : "" }, [
    werte.kategorie !== "" && { name: "kategorie", text: filterText("Kategorie", KATEGORIE_OPTIONEN, werte.kategorie) },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
    werte.handeln !== "" && { name: "handeln", text: "Kündigungstermin in 90 Tagen" },
    kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);

  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v) p.set(k, v);
    if (kandidaten) p.set("kandidaten", "1");
    if (seite > 1) p.set("seite", String(seite));
    const q = p.toString();
    return q ? `/vertraege?${q}` : "/vertraege";
  };

  return (
    <>
      <Seitenkopf
        titel={VERTRAEGE_TITEL}
        erklaerung="Versicherungen, Versorger, Wartung und mehr: Laufzeit, Kündigungsfrist und Jahreskosten. Mietverträge stehen am Mietverhältnis."
        aktionen={
          schreiben && (
            <VertragDialog
              knopf="Vertrag anlegen"
              knopfVariante="primaer"
              icon="plus"
              titel="Vertrag anlegen"
              aktion={legeVertragAnAktion}
              optionen={optionen}
              absenden="Anlegen"
            />
          )
        }
      />
      <div>
        <FilterKlappe marken={marken} vorweg={<KandidatenUmschalter pfad="/vertraege" suche={s as Record<string, string | string[] | undefined>} className="self-start sm:-mt-2" />}>
          <form method="get" action="/vertraege" className="grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-[repeat(3,minmax(0,1fr))_auto] @4xl:items-end">
            <KandidatenFeld aktiv={kandidaten} />
            <label className={feld}>
              Kategorie
              <Auswahl name="kategorie" optionen={KATEGORIE_OPTIONEN} leer="alle" defaultValue={werte.kategorie} />
            </label>
            <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
            <label className="flex items-center gap-2.5 text-sm font-medium sm:pb-2.5">
              <input type="checkbox" name="handeln" value="ja" defaultChecked={werte.handeln === "ja"} className="size-4 accent-akzent" />
              Nur mit Kündigungstermin in 90 Tagen
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3 @lg:col-span-2 @4xl:col-span-1">
              {gefiltert && (
                <Link href={kandidaten ? "/vertraege?kandidaten=1" : "/vertraege"} className={buttonKlassen("geist", "klein")}>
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
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Vertrag" : "Verträge"}
          {gefiltert && " (gefiltert)"}
          {liste.seiten > 1 && ` · Summe über alle ${liste.gesamt}: ${formatiereEuro(liste.summeJahreskostenCent)} im Jahr`}
        </p>
        {/* Eigene Grenze (Paket „listen“, wie bei den Buchungen): Kopf und Filter werden zuerst bereit, dann die Zeilen. */}
        <Suspense fallback={null}>
          <VertragsListe
            vertraege={liste.eintraege}
            optionen={optionen}
            schreiben={schreiben}
            loeschen={darfUnterangabeLoeschen(akteur)}
            mitOrt
            summeCent={liste.gesamt > 0 ? liste.summeJahreskostenCent : undefined}
            leerText={gefiltert ? "Keine Verträge zu diesem Filter." : "Noch keine Verträge erfasst."}
          />
        </Suspense>
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={seitenLink} />
      </div>
    </>
  );
}
