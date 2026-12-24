import type { Metadata } from "next";
import { schadenOptionen } from "@/components/schaeden/optionen";
import { SchadenDialog } from "@/components/schaeden/schaden-dialog";
import { SchaedenFilterFormular, type SchaedenFilterWerte } from "@/components/schaeden/schaeden-filter";
import { SchaedenListe } from "@/components/schaeden/schaeden-liste";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { heute } from "@/lib/datum";
import { ortsOptionen } from "@/lib/orts-optionen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben } from "@/server/access/regeln";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { listeSchaeden } from "@/server/dienste/schaeden";
import { leseSchadenFilter, type SchadenFilter } from "@/server/dienste/schaeden-filter";
import { legeSchadenAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Schäden" };

export default async function SchaedenSeite({ searchParams }: PageProps<"/schaeden">) {
  const akteur = await akteurFuerSeite();
  const suche = await searchParams;
  const wert = (name: string) => (typeof suche[name] === "string" ? (suche[name] as string).slice(0, 100) : "");
  const werte: SchaedenFilterWerte = { status: wert("status") || "offen", dringlichkeit: wert("dringlichkeit"), ort: wert("ort") };
  let filter: SchadenFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseSchadenFilter({ ...werte, status: werte.status === "alle" ? "" : werte.status, seite: wert("seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [liste, auswahl] = await Promise.all([listeSchaeden(akteur, filter), aufgabenAuswahl(akteur)]);
  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v && !(k === "status" && v === "offen")) p.set(k, v);
    if (seite > 1) p.set("seite", String(seite));
    return p.size ? `/schaeden?${p}` : "/schaeden";
  };
  return (
    <>
      <Seitenkopf
        titel="Schäden"
        beschreibung="Mängel und Reparaturen an Wohnobjekten und Einheiten, vom Melden bis zur Rechnung. Mieter mit Zugang melden selbst."
        aktionen={
          darfSchreiben(akteur) && (
            <SchadenDialog knopf="Schaden erfassen" knopfVariante="primaer" icon="plus" titel="Schaden erfassen" aktion={legeSchadenAnAktion} optionen={schadenOptionen(auswahl, heute())} absenden="Anlegen" />
          )
        }
      />
      <div>
        <SchaedenFilterFormular werte={werte} orte={ortsOptionen(auswahl, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" })} />
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Schaden" : "Schäden"}
          {werte.status === "offen" && " offen"}
          {" · dringendste zuerst"}
        </p>
        <SchaedenListe schaeden={liste.eintraege} mitOrt leerText={werte.status === "offen" ? "Keine offenen Schäden." : "Keine Schäden zu diesem Filter."} />
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={seitenLink} />
      </div>
    </>
  );
}
