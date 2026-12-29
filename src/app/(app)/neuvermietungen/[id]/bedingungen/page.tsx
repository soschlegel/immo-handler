import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BedingungenFormular } from "@/components/neuvermietung/bedingungen-formular";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { datumZuEingabe, formatiereZeitpunkt, heute } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeVertragsbedingungen } from "@/server/dienste/vertragsbedingungen";

export const metadata: Metadata = { title: "Vertragsbedingungen" };

/** Vertragsbedingungen einer Neuvermietung: Grundlage für Entwurf fürs Amt und Mietvertrag. */
export default async function BedingungenSeite({ params }: PageProps<"/neuvermietungen/[id]/bedingungen">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur) || akteur.art !== "sitzung") notFound();
  const b = await oder404(holeVertragsbedingungen(akteur, id));
  const o = b.wohnung.wohnobjekt;
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Interessenten", href: "/interessenten" }, { text: `Neuvermietung ${o.name} · ${b.wohnung.bezeichnung}`, href: `/neuvermietungen/${id}` }, { text: "Vertragsbedingungen" }]} />}
        titel="Vertragsbedingungen"
        beschreibung="Was schon vor der Übernahme feststeht. Entwurf fürs Amt und Mietvertrag sind daraus vorbelegt; Miete, Nebenkosten und Kaution kommen aus dem Angebot, Mieter und Personen bei Einzug vom Interessenten."
      />
      <div className="mb-6 flex flex-col gap-3">
        <Meldung ton="hinweis">
          Muster der App, nicht anwaltlich geprüft – keine Rechtsberatung. Offenes darf offen bleiben; es steht dann als „noch offen“ im Entwurf.
          {b.offen && !b.gespeichert && (
            <>
              {" "}
              {b.letzterVertragVom
                ? `Vorbelegt aus dem letzten Mietvertrag der Einheit vom ${formatiereZeitpunkt(b.letzterVertragVom).slice(0, 10)}, ohne Zustand, Mietzeit, Mieterhöhung und Sondervereinbarungen.`
                : "Vorbelegt mit den Standardwerten der Vorlage."}{" "}
              {b.schluesselDerEinheit.length > 0 && "Die Schlüssel stehen so da, wie sie an der Wohnung gepflegt sind. "}
              Es gilt erst, was Sie speichern.
            </>
          )}
        </Meldung>
        <p className="lesebreite text-sm text-gedaempft">
          {b.umlageVorgabe ? "Die Umlageschlüssel sind am Wohnobjekt vorgegeben und hier für diesen Vertrag änderbar." : "Für dieses Wohnobjekt sind noch keine Umlageschlüssel vorgegeben."}{" "}
          <Verweis imText href={`/wohnobjekte/${o.id}/umlageschluessel`}>Umlageschlüssel am Wohnobjekt</Verweis>
        </p>
        {b.kontoVerborgen && !b.angaben.zahlung.iban && <Meldung ton="hinweis">Für diese Einheit ist ein Konto für die Miete hinterlegt, das Sie nicht sehen dürfen. Bitte einen Administrator, die Entwürfe zu erzeugen, wenn es darin stehen soll.</Meldung>}
      </div>
      <BedingungenFormular id={b.id} version={b.version} angaben={b.angaben} gespeichert={b.gespeichert} bearbeiten={b.offen} heute={datumZuEingabe(heute())} konten={b.konten} sonstige={b.sonstige} haushaltsstromCent={b.haushaltsstromCent} schluesselDerEinheit={b.schluesselDerEinheit} />
    </>
  );
}
