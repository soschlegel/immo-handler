import type { Metadata } from "next";
import { LinkListe } from "@/components/interessenten/linkliste";
import { LinkFilterFormular, type LinkFilterWerte } from "@/components/interessenten/linkliste-filter";
import { zeitraumNeuvermietung } from "@/components/neuvermietung/neuvermietungen-liste";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { ortsOptionen } from "@/lib/orts-optionen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { leseLinkFilter, type LinkFilter } from "@/server/dienste/interessenten-filter";
import { listeNeuvermietungen } from "@/server/dienste/neuvermietungen";
import { listeEinladungslinks } from "@/server/dienste/interessenten-linkliste";

export const metadata: Metadata = { title: "Offene Links" };

export default async function OffeneLinksSeite({ searchParams }: PageProps<"/interessenten/links">) {
  const akteur = await akteurFuerSeite();
  const suche = await searchParams;
  const wert = (name: string) => (typeof suche[name] === "string" ? (suche[name] as string).slice(0, 100) : "");
  const werte: LinkFilterWerte = { ort: wert("ort"), neuvermietung: wert("neuvermietung"), phase: wert("phase"), zustand: wert("zustand"), beendete: wert("beendete") === "1" ? "1" : "" };
  let filter: LinkFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseLinkFilter({ ...werte, seite: wert("seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [liste, auswahl, vorgaenge] = await Promise.all([listeEinladungslinks(akteur, filter), aufgabenAuswahl(akteur), listeNeuvermietungen(akteur, { zustand: "alle", proSeite: 200 })]);
  // Zur Wahl stehen die offenen und die gerade gefilterte.
  const neuvermietungen = vorgaenge.eintraege
    .filter((n) => n.offen || n.id === werte.neuvermietung)
    .map((n) => ({ wert: n.id, text: `${n.wohnung.wohnobjekt.name} · ${n.wohnung.bezeichnung}, ${zeitraumNeuvermietung(n)}` }));
  const seitenLink = (seite: number) => {
    const p = new URLSearchParams(Object.entries(werte).filter(([, v]) => v));
    if (seite > 1) p.set("seite", String(seite));
    return p.size ? `/interessenten/links?${p}` : "/interessenten/links";
  };
  const gefiltert = Object.values(werte).some(Boolean);
  return (
    <>
      <Seitenkopf titel="Offene Links" beschreibung="Alle Einladungslinks, über die Interessenten gerade Angaben machen können. Ein Link lässt sich nicht noch einmal anzeigen. Link verloren? Neuen erzeugen, der alte wird damit ungültig." />
      <div>
        <LinkFilterFormular werte={werte} neuvermietungen={neuvermietungen} orte={ortsOptionen(auswahl, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" })} />
        {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
        <p className="mb-3 text-sm text-gedaempft">
          {liste.gesamt} {liste.gesamt === 1 ? "Link" : "Links"}
        </p>
        <LinkListe links={liste.eintraege} jetzt={new Date()} mitOrt leerText={gefiltert ? "Keine Links zu diesem Filter." : "Keine offenen Links. Sie erzeugen welche am Interessenten oder an der Neuvermietung."} />
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={seitenLink} />
      </div>
    </>
  );
}
