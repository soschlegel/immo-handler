import type { Metadata } from "next";
import { ErmittlungAnsicht } from "@/components/neuvermietung/ermittlung-ansicht";
import { ErmittlungFormular } from "@/components/neuvermietung/ermittlung-formular";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeNebenkostenErmittlung } from "@/server/dienste/neuvermietung-ermittlung";
import { holeNeuvermietung } from "@/server/dienste/neuvermietungen";

export const metadata: Metadata = { title: "Nebenkosten ermitteln" };

const TITEL = "Nebenkosten aus der letzten Abrechnung";

/** Vorschlag für kalte Nebenkosten, Heizkosten und Haushaltsstrom aus der jüngsten versendeten Nebenkostenabrechnung, mit Rechenweg. */
export default async function ErmittlungSeite({ params }: PageProps<"/neuvermietungen/[id]/ermittlung">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const n = await oder404(holeNeuvermietung(akteur, id));
  const e = await oder404(holeNebenkostenErmittlung(akteur, id));
  const bearbeiten = n.offen && akteur.art === "sitzung" && (await rechteAmOrt(akteur, { wohnungId: n.wohnungId })).schreiben;
  const zurueck = `/neuvermietungen/${id}`;
  const pfad = [
    { text: "Interessenten", href: "/interessenten" },
    { text: `Neuvermietung ${n.wohnung.wohnobjekt.name} · ${n.wohnung.bezeichnung}`, href: zurueck },
  ];
  const kopf = <Seitenkopf vorzeile={<Brotkrumen pfad={[...pfad, { text: "Ermittlung" }]} />} titel={TITEL} />;
  if (!e.abrechnung) {
    return (
      <>
        {kopf}
        <Meldung ton="hinweis">
          Für diese Einheit gibt es keine versendete oder erledigte Nebenkostenabrechnung. Aus Entwürfen ermittelt die App nichts.
          {e.vorauszahlungCent !== null && ` Als Anhalt für die Summe: Die Vorauszahlung des letzten Mietverhältnisses beträgt ${euroText(e.vorauszahlungCent)} im Monat, ohne Aufteilung.`}{" "}
          <Verweis imText href={zurueck}>Zurück zur Neuvermietung</Verweis>
        </Meldung>
      </>
    );
  }
  const a = e.abrechnung;
  const personen = a.personen === null ? "Wie viele Personen dort wohnten, ist nicht eingetragen." : `Dort ${a.personen === 1 ? "wohnte eine Person" : `wohnten ${a.personen} Personen`}.`;
  const vorspann = (
    <div className="flex flex-col gap-3 text-sm">
      <p className="lesebreite">
        Grundlage: <Verweis imText href={`/abrechnungen/${a.id}`}>Nebenkostenabrechnung {a.jahr}</Verweis>, Abrechnungszeitraum {zeitraumText(leseDatum(e.eingabe.zeitraumVon)!, leseDatum(e.eingabe.zeitraumBis)!)}, abgerechnete Mietzeit {formatiereDatum(a.mietzeitVon)} bis {formatiereDatum(a.mietzeitBis)}.
      </p>
      <Meldung ton="hinweis">
        <ul className="flex list-disc flex-col gap-1 pl-5" data-testid="ermittlung-hinweise">
          <li>Der Verbrauch ist der des bisherigen Haushalts aus einem zurückliegenden Jahr. {personen} Ein anderer Haushalt und heutige Preise können abweichen.</li>
          {a.bewohnerGeaendert && <li>Die Zahl der Bewohner hat sich im Abrechnungszeitraum geändert oder ist verschieden eingetragen. Verbrauchskosten sagen dann weniger aus.</li>}
          {e.eingabe.posten.some((p) => p.umlagefaehig && p.vermerk) && <li>Bei einzelnen Posten fehlte der abgelesene Verbrauch oder die Aufteilung ist vermerkt; das steht jeweils am Posten.</li>}
          <li>Was der Mieter direkt mit einem Versorger abrechnet, zum Beispiel Strom oder Gas einer Etagenheizung, fehlt in der Abrechnung und damit hier.</li>
          <li>Haushaltsstrom zählt nicht zur Bruttokaltmiete und nicht zu den Heizkosten. Allgemeinstrom des Hauses gehört zu den kalten Nebenkosten.</li>
        </ul>
      </Meldung>
    </div>
  );
  const bisher = { kaltmieteCent: n.kaltmieteCent, KALT: n.kalteNebenkostenCent, HEIZUNG: n.heizkostenCent, STROM: n.haushaltsstromCent };
  if (bearbeiten) return <ErmittlungFormular titel={TITEL} beschreibung="Ein Vorschlag fürs Angebot. Übernommen wird erst mit Ihrem Klick." pfad={pfad} zurueck={zurueck} id={id} version={n.version} eingabe={e.eingabe} bisher={bisher} vorspann={vorspann} />;
  return (
    <>
      {kopf}
      <div className="flex flex-col gap-6">
        {vorspann}
        <ErmittlungAnsicht eingabe={e.eingabe} bisher={bisher} felder={false} />
      </div>
    </>
  );
}
