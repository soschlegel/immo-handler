import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import type { Metadata } from "next";
import Link from "next/link";
import { AufgabeDialog } from "@/components/aufgaben/aufgabe-dialog";
import { AufgabenFilterFormular, type AufgabenFilterWerte } from "@/components/aufgaben/aufgaben-filter";
import { AufgabenListe } from "@/components/aufgaben/aufgaben-liste";
import { aufgabenOptionen } from "@/components/aufgaben/felder";
import { buttonKlassen } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { heute as heuteBerechnen } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { aufgabenAuswahl, listeAufgaben } from "@/server/dienste/aufgaben";
import { leseAufgabenFilter, type AufgabenFilter } from "@/server/dienste/aufgaben-filter";
import { legeAufgabeAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Aufgaben" };

type Suche = Record<string, string | string[] | undefined>;

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 100) : "";
}

export default async function AufgabenSeite({ searchParams }: PageProps<"/aufgaben">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const heute = heuteBerechnen();
  const schreiben = darfSchreiben(akteur);
  const loeschen = darfUnterangabeLoeschen(akteur);

  const werte: AufgabenFilterWerte = {
    status: wert(s, "status") || "offen",
    prioritaet: wert(s, "prioritaet"),
    ort: wert(s, "ort"),
    faellig: wert(s, "faellig"),
  };
  let filter: AufgabenFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseAufgabenFilter({ ...werte, status: werte.status === "alle" ? "" : werte.status, seite: wert(s, "seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [liste, auswahl] = await Promise.all([listeAufgaben(akteur, filter), aufgabenAuswahl(akteur, undefined, { auchKandidaten: auchKandidaten(s) })]);
  const optionen = aufgabenOptionen(auswahl);

  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v && !(k === "status" && v === "offen")) p.set(k, v);
    if (seite > 1) p.set("seite", String(seite));
    const q = p.toString();
    return q ? `/aufgaben?${q}` : "/aufgaben";
  };

  return (
    <>
      <Seitenkopf
        titel="Aufgaben"
        beschreibung="Was an Wohnobjekten und Wohnungen zu tun ist: mit Status, Priorität und Fälligkeit."
        aktionen={
          schreiben && (
            <AufgabeDialog
              knopf="Aufgabe anlegen"
              knopfVariante="primaer"
              icon="plus"
              titel="Aufgabe anlegen"
              aktion={legeAufgabeAnAktion}
              optionen={optionen}
              absenden="Anlegen"
            />
          )
        }
      />
      <KandidatenUmschalter pfad="/aufgaben" suche={s as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />
      <div className="max-w-5xl">
        <AufgabenFilterFormular werte={werte} orte={optionen.orte} basis="/aufgaben" />
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Aufgabe" : "Aufgaben"}
          {werte.status === "offen" && " offen"}
          {(werte.prioritaet || werte.ort || werte.faellig || !["offen", "alle"].includes(werte.status)) && " (gefiltert)"}
          {" · fälligste zuerst"}
        </p>
        <AufgabenListe
          aufgaben={liste.eintraege}
          optionen={optionen}
          heute={heute}
          schreiben={schreiben}
          loeschen={loeschen}
          mitOrt
          leerText={werte.status === "offen" ? "Keine offenen Aufgaben." : "Keine Aufgaben zu diesem Filter."}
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
