import type { Metadata } from "next";
import { InteressentenFilterFormular, type InteressentenFilterWerte } from "@/components/interessenten/interessenten-filter";
import { InteressentenListe } from "@/components/interessenten/interessenten-liste";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { heute } from "@/lib/datum";
import { ortsOptionen } from "@/lib/orts-optionen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { listeInteressenten } from "@/server/dienste/interessenten";
import { leseInteressentenFilter, type InteressentenFilter } from "@/server/dienste/interessenten-filter";

export const metadata: Metadata = { title: "Alle Interessenten" };

/** Alle Interessenten einzeln, über alle Neuvermietungen; auch beendete (Löschfristen). */
export default async function AlleInteressentenSeite({ searchParams }: PageProps<"/interessenten/alle">) {
  const akteur = await akteurFuerSeite();
  const suche = await searchParams;
  const wert = (name: string) => (typeof suche[name] === "string" ? (suche[name] as string).slice(0, 100) : "");
  const werte: InteressentenFilterWerte = { stand: wert("stand") || "offen", ort: wert("ort") };
  let filter: InteressentenFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseInteressentenFilter({ ...werte, stand: werte.stand === "alle" ? "" : werte.stand, seite: wert("seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [liste, auswahl] = await Promise.all([listeInteressenten(akteur, filter), aufgabenAuswahl(akteur)]);
  const seitenLink = (seite: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(werte)) if (v && !(k === "stand" && v === "offen")) p.set(k, v);
    if (seite > 1) p.set("seite", String(seite));
    return p.size ? `/interessenten/alle?${p}` : "/interessenten/alle";
  };
  return (
    <>
      <Seitenkopf vorzeile={<Brotkrumen pfad={[{ text: "Interessenten", href: "/interessenten" }, { text: "Alle" }]} />} titel="Alle Interessenten" beschreibung="Die Interessenten aller Neuvermietungen einzeln. Neue legen Sie an der Neuvermietung oder an der Einheit an." />
      <div>
        <InteressentenFilterFormular werte={werte} orte={ortsOptionen(auswahl, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" })} />
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Interessent" : "Interessenten"}
          {werte.stand === "offen" && " offen"}
        </p>
        <InteressentenListe interessenten={liste.eintraege} heute={heute()} mitOrt leerText={werte.stand === "offen" ? "Keine offenen Interessenten." : "Keine Interessenten zu diesem Filter."} />
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={seitenLink} />
      </div>
    </>
  );
}
