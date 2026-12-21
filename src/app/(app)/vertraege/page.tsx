import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { ListFilter } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buchungsOptionen } from "@/components/finanzen/felder";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KATEGORIE_OPTIONEN } from "@/components/vertraege/felder";
import { VertragDialog } from "@/components/vertraege/vertrag-dialog";
import { VertragsListe } from "@/components/vertraege/vertrags-liste";
import { formatiereEuro } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { leseVertragsFilter, listeVertraege, type VertragsFilter } from "@/server/dienste/vertraege";
import { legeVertragAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Verträge" };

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
  const [liste, auswahl] = await Promise.all([listeVertraege(akteur, filter), finanzAuswahl(akteur, undefined, { auchKandidaten: auchKandidaten(s) })]);
  const optionen = buchungsOptionen(auswahl);
  const gefiltert = Object.values(werte).some(Boolean);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";

  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v) p.set(k, v);
    if (seite > 1) p.set("seite", String(seite));
    const q = p.toString();
    return q ? `/vertraege?${q}` : "/vertraege";
  };

  return (
    <>
      <Seitenkopf
        titel="Verträge"
        beschreibung="Versicherungen, Versorger, Wartung und mehr: Laufzeit, Kündigungsfrist und Jahreskosten."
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
      <KandidatenUmschalter pfad="/vertraege" suche={s as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />
      <div className="max-w-5xl">
        <Karte className="mb-4 p-4">
          <form method="get" action="/vertraege" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end">
            <label className={feld}>
              Kategorie
              <Auswahl name="kategorie" optionen={KATEGORIE_OPTIONEN} leer="alle" defaultValue={werte.kategorie} />
            </label>
            <label className={feld}>
              Ort
              <Auswahl name="ort" optionen={[...optionen.orte, { wert: "ohne", text: "übergreifend (ohne Ort)" }]} leer="alle" defaultValue={werte.ort} />
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium sm:pb-2.5">
              <input type="checkbox" name="handeln" value="ja" defaultChecked={werte.handeln === "ja"} className="size-4 accent-akzent" />
              Nur mit Kündigungstermin in 90 Tagen
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2 lg:col-span-1">
              {gefiltert && (
                <Link href="/vertraege" className={buttonKlassen("geist", "klein")}>
                  Filter zurücksetzen
                </Link>
              )}
              <button type="submit" className={buttonKlassen("primaer", "klein")}>
                <ListFilter aria-hidden />
                Anwenden
              </button>
            </div>
          </form>
        </Karte>
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Vertrag" : "Verträge"}
          {gefiltert && " (gefiltert)"}
          {liste.seiten > 1 && ` · Summe über alle ${liste.gesamt}: ${formatiereEuro(liste.summeJahreskostenCent)} im Jahr`}
        </p>
        <VertragsListe
          vertraege={liste.eintraege}
          optionen={optionen}
          schreiben={schreiben}
          loeschen={darfUnterangabeLoeschen(akteur)}
          mitOrt
          summeCent={liste.gesamt > 0 ? liste.summeJahreskostenCent : undefined}
          leerText={gefiltert ? "Keine Verträge zu diesem Filter." : "Noch keine Verträge erfasst."}
        />
        {liste.seiten > 1 && (
          <nav aria-label="Seiten" className="mt-4 flex items-center justify-between gap-3 text-sm">
            {liste.seite > 1 ? (
              <Link href={seitenLink(liste.seite - 1)} className={buttonKlassen("sekundaer", "klein")}>
                Zurück
              </Link>
            ) : (
              <span />
            )}
            <span className="text-gedaempft">
              Seite {liste.seite} von {liste.seiten}
            </span>
            {liste.seite < liste.seiten ? (
              <Link href={seitenLink(liste.seite + 1)} className={buttonKlassen("sekundaer", "klein")}>
                Weiter
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </>
  );
}
