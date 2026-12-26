import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NeuvermietungenFilterFormular, type NeuvermietungFilterWerte } from "@/components/neuvermietung/neuvermietungen-filter";
import { NeuvermietungenListe } from "@/components/neuvermietung/neuvermietungen-liste";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { Verweis } from "@/components/ui/verweis";
import { ortsOptionen } from "@/lib/orts-optionen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { listeNeuvermietungen } from "@/server/dienste/neuvermietungen";
import { leseNeuvermietungFilter, type NeuvermietungFilter } from "@/server/dienste/neuvermietungen-schemata";

export const metadata: Metadata = { title: "Interessenten" };

/** Neuvermietungen (Paket „neuvermietung“); die einzelnen Interessenten stehen je Vorgang und unter /interessenten/alle. */
export default async function NeuvermietungenSeite({ searchParams }: PageProps<"/interessenten">) {
  const suche = await searchParams;
  const wert = (name: string) => (typeof suche[name] === "string" ? (suche[name] as string).slice(0, 100) : "");
  // Lesezeichen auf die frühere Liste der Interessenten mit Stand-Filter
  if (wert("stand")) redirect(`/interessenten/alle?${new URLSearchParams({ stand: wert("stand"), ...(wert("ort") ? { ort: wert("ort") } : {}) })}`);
  const akteur = await akteurFuerSeite();
  const werte: NeuvermietungFilterWerte = { zustand: wert("zustand") || "offen", ort: wert("ort") };
  let filter: NeuvermietungFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseNeuvermietungFilter({ ...werte, seite: wert("seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [liste, auswahl] = await Promise.all([listeNeuvermietungen(akteur, filter), aufgabenAuswahl(akteur)]);
  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v && !(k === "zustand" && v === "offen")) p.set(k, v);
    if (seite > 1) p.set("seite", String(seite));
    return p.size ? `/interessenten?${p}` : "/interessenten";
  };
  const offene = werte.zustand === "offen";
  return (
    <>
      <Seitenkopf
        titel="Interessenten"
        beschreibung="Je Einheit ein Vorgang „Neuvermietung“ mit Angebot, Exposé, Besichtigungen, Interessenten und Links."
      />
      <div>
        <NeuvermietungenFilterFormular werte={werte} orte={ortsOptionen(auswahl, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" })} />
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
          <p className="text-gedaempft">
            {liste.gesamt} {liste.gesamt === 1 ? "Neuvermietung" : "Neuvermietungen"}
            {offene && " offen"}
          </p>
          <Verweis href="/interessenten/alle">Alle Interessenten einzeln</Verweis>
        </div>
        <NeuvermietungenListe
          neuvermietungen={liste.eintraege}
          leerText={offene && !werte.ort ? "Keine offene Neuvermietung" : "Keine Neuvermietungen zu diesem Filter"}
          leerHinweis={offene ? "Sie beginnen eine an der Einheit unter „Vermietung“." : undefined}
        />
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={seitenLink} />
      </div>
    </>
  );
}
