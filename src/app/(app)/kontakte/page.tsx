import { Contact } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AdressbuchFilterFormular, type AdressbuchFilterWerte } from "@/components/kontakte/adressbuch-filter";
import { AdressbuchTabelle } from "@/components/kontakte/adressbuch-tabelle";
import { kontaktFelder } from "@/components/kontakte/felder";
import { KontaktAnlegen } from "@/components/kontakte/kontakt-dialog";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { Verweis } from "@/components/ui/verweis";
import { ART_GRUPPEN, leseArten } from "@/lib/kontakte/adressbuch";
import { parameter, type Suchparameter } from "@/lib/listen";
import { ortsOptionen } from "@/lib/orts-optionen";
import { ADRESSGRUPPE_BEREICH, sichtbarFuer } from "@/lib/ansicht/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { adressbuchOrte, listeAdressbuch, type AdressbuchFilter } from "@/server/dienste/adressbuch";
import { kontaktObjektAuswahl } from "@/server/dienste/kontakt-objekte";

export const metadata: Metadata = { title: "Adressbuch" };

const ALLGEMEIN = { wert: "allgemein", text: "Allgemein (für alle Objekte)" };

export default async function AdressbuchSeite({ searchParams }: PageProps<"/kontakte">) {
  const akteur = await akteurFuerSeite();
  const sp = (await searchParams) as Suchparameter;
  const kandidaten = parameter(sp, "kandidaten") === "1";
  const gewaehlt = [sp.art ?? []].flat();
  // Paket „ansicht“: ausgeblendete Gruppen fehlen, solange keine Art gewählt ist (z. B. Mieter in „Eigenheim“)
  const sichtbar = sichtbarFuer(akteur);
  const gruppen = ART_GRUPPEN.map((g) => g.id).filter((id) => !(id in ADRESSGRUPPE_BEREICH) || sichtbar(ADRESSGRUPPE_BEREICH[id]));
  const auswahl = await adressbuchOrte(akteur, kandidaten);
  const orte = [ALLGEMEIN, ...ortsOptionen(auswahl, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" })];
  const ort = parameter(sp, "ort");
  const werte: AdressbuchFilterWerte = {
    suche: parameter(sp, "suche"),
    gruppen: ART_GRUPPEN.map((g) => g.id).filter((id) => gewaehlt.includes(id)),
    // Ein Ort, den es für die Person nicht gibt (alter Link), zählt wie keiner.
    ort: orte.some((o) => o.wert === ort) ? ort : "",
    fruehere: parameter(sp, "fruehere") === "1",
    kandidaten,
  };
  const [ortArt, ortId] = werte.ort.split(":");
  const filter: AdressbuchFilter = {
    arten: leseArten(werte.gruppen.length || gruppen.length === ART_GRUPPEN.length ? werte.gruppen : gruppen).arten,
    suche: werte.suche,
    allgemein: werte.ort === "allgemein",
    ort: ortId ? { art: ortArt === "wohnung" ? "wohnung" : "wohnobjekt", id: ortId } : undefined,
    fruehere: werte.fruehere,
    kandidaten,
    seite: Number(parameter(sp, "seite")) || 1,
  };
  const liste = await listeAdressbuch(akteur, filter);
  const adresse = (o: { seite?: number; fruehere?: boolean }) => {
    const p = new URLSearchParams();
    if (werte.suche) p.set("suche", werte.suche);
    for (const g of werte.gruppen) p.append("art", g);
    if (werte.ort) p.set("ort", werte.ort);
    if (o.fruehere ?? werte.fruehere) p.set("fruehere", "1");
    if (kandidaten) p.set("kandidaten", "1");
    if (o.seite && o.seite > 1) p.set("seite", String(o.seite));
    return p.size ? `/kontakte?${p}` : "/kontakte";
  };
  const allgemeinErlaubt = darfVerwalten(akteur);
  const ziele = darfSchreiben(akteur) ? await kontaktObjektAuswahl(akteur) : [];
  const zielOptionen = [...(allgemeinErlaubt ? [ALLGEMEIN] : []), ...ortsOptionen({ objekte: ziele, wohnungen: [] }, { objektWert: (id) => `wohnobjekt:${id}` })];
  const gefiltert = Boolean(werte.suche || werte.gruppen.length || werte.ort || kandidaten);

  return (
    <>
      <Seitenkopf
        titel="Adressbuch"
        erklaerung="Kontakte, Eigentümer, Hausverwaltungen und Mieter in einer Liste. Der Name führt dorthin, wo die Angaben gepflegt werden."
        aktionen={
          zielOptionen.length > 0 && (
            <KontaktAnlegen
              knopfVariante="primaer"
              beschreibung="Mieter legen Sie am Mietverhältnis an, Bürgen und Angehörige dort unter „Weitere Kontakte“."
              felder={kontaktFelder("wohnobjekt", { orte: zielOptionen, mitFreigabe: false })}
              werte={{ ort: allgemeinErlaubt ? "allgemein" : "" }}
            />
          )
        }
      />
      <div>
        <AdressbuchFilterFormular werte={werte} orte={orte} gruppen={gruppen} />
        <p className="mb-3 text-sm text-gedaempft">
          <span className="font-medium text-text">
            {liste.gesamt} {liste.gesamt === 1 ? "Eintrag" : "Einträge"}
          </span>
          {gefiltert && " (gefiltert)"}
          {liste.fruehereAusgeblendet > 0 && (
            <>
              {" · "}
              <Verweis imText href={adresse({ fruehere: true })}>
                {liste.fruehereAusgeblendet} {liste.fruehereAusgeblendet === 1 ? "früheren Mieter" : "frühere Mieter"} zeigen
              </Verweis>
            </>
          )}
        </p>
        {liste.gesamt === 0 ? (
          <LeererZustand kompakt={gefiltert} icon={Contact} titel={gefiltert ? "Keine Einträge zu diesem Filter." : "Noch keine Einträge"} text={gefiltert ? undefined : "Hier erscheinen Kontakte, Mieter, Eigentümer und Hausverwaltungen, sobald es sie gibt."} />
        ) : (
          <Suspense fallback={null}>
            <AdressbuchTabelle eintraege={liste.eintraege} />
          </Suspense>
        )}
        <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={(seite) => adresse({ seite })} />
      </div>
    </>
  );
}
